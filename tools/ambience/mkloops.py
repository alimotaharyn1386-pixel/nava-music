"""Build seamless ambience loops from the chosen Commons recordings.
Each layer: decode -> mono 48 kHz -> high-pass 40 Hz (rumble/handling) -> pick the calmest window -> crossfade loop
(last X s of the window blended equal-power into its start) -> loudness-normalise to -23 LUFS (EBU R128) with
true-peak <= -2 dBTP -> pad 1 s circular on each side (decoder-delay-proof loop points) -> MP3 mono 96 kbps."""
import numpy as np, subprocess, json, sys, os
from scipy import signal
SR=48000; PAD=1.0; X=2.0
import pathlib
HERE=pathlib.Path(__file__).parent
# usage: python3 tools/ambience/mkloops.py <dir with the original Commons files> <out dir>
RAW=sys.argv[1] if len(sys.argv)>1 else "raw"; OUT=sys.argv[2] if len(sys.argv)>2 else "out"
L=json.load(open(HERE/"layers.json"))
def load(f,ss,t):
    raw=subprocess.run(["ffmpeg","-v","error","-ss",str(ss),"-t",str(t),"-i",f,"-ac","1","-ar",str(SR),"-af","highpass=f=40:poles=2","-f","f32le","-"],capture_output=True,check=True).stdout
    return np.frombuffer(raw,np.float32).astype(np.float64)
def st_db(x,win=0.1):
    n=int(SR*win); k=len(x)//n; return 20*np.log10(np.sqrt((x[:k*n].reshape(k,n)**2).mean(1))+1e-9)
def choose(x,Ls,trough):
    """start that minimises loud outliers inside the window (+ end-on-trough for waves)"""
    db=st_db(x); hop=0.1; n=int(Ls/hop); best=None
    env=np.convolve(db,np.ones(15)/15,"same")
    for s in range(0,len(db)-n-int((X+0.2)/hop)):
        w=db[s:s+n]; score=(np.percentile(w,99.5)-np.median(w))
        if trough: score+= (env[s]-env[s:s+n].min())*0.5+(env[s+n]-env[s:s+n].min())*0.5
        if best is None or score<best[0]: best=(score,s)
    return best[1]*hop
def make_loop(seg,Ls):
    n=int(Ls*SR); x=int(X*SR); t=np.linspace(0,np.pi/2,x)
    y=seg[:n].copy(); y[:x]=seg[:x]*np.sin(t)+seg[n:n+x]*np.cos(t)
    return y
def lufs(path_or_arr):
    p="/tmp/_m.wav"
    if not isinstance(path_or_arr,str): wav(p,path_or_arr)
    else: p=path_or_arr
    out=subprocess.run(["ffmpeg","-nostats","-i",p,"-af","ebur128=peak=true","-f","null","-"],capture_output=True,text=True).stderr
    I=float(out.split("Integrated loudness:")[1].split("I:")[1].split("LUFS")[0]); TP=float(out.split("True peak:")[1].split("Peak:")[1].split("dBFS")[0])
    return I,TP
def wav(p,a):
    import wave; a16=np.clip(a,-1,1); w=wave.open(p,"wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((a16*32767).astype("<i2").tobytes()); w.close()
def tame(seg,crest):
    """optional per layer: look-ahead peak limiter (1 ms attack, 50 ms release) so peaks sit at most `crest` dB above the
    loudness; keeps very impulsive sources (fire crackle) from slamming the mixer's limiter once trimmed up to level"""
    I,_=lufs(seg); seg=seg*10**((-30-I)/20); wav("/tmp/_t.wav",seg)
    raw=subprocess.run(["ffmpeg","-v","error","-i","/tmp/_t.wav","-af",f"alimiter=limit={10**((crest-30)/20):.4f}:attack=1:release=50:level=disabled:asc=1","-f","f32le","-"],capture_output=True,check=True).stdout
    return np.frombuffer(raw,np.float32).astype(np.float64)[:len(seg)]
os.makedirs(OUT,exist_ok=True); report={}
for name,c in L.items():
    x=load(os.path.join(RAW,c["file"]),c["from"],c["to"]-c["from"])
    s=choose(x,c["len"],c.get("trough",False)); i0=int(s*SR)
    seg=x[i0:i0+int((c["len"]+X+0.1)*SR)]
    if c.get("crest"): seg=tame(seg,c["crest"])
    y=make_loop(seg,c["len"])
    I,TP=lufs(y); gdb=min(-23-I,-1.5-TP); y=y*10**(gdb/20)   # -23 LUFS, or less when true peak would pass -1.5 dBTP
    n=len(y); p=int(PAD*SR); padded=np.concatenate([y[n-p:],y,y[:p]])
    wav(f"{OUT}/{name}.wav",padded)
    subprocess.run(["ffmpeg","-v","error","-y","-i",f"{OUT}/{name}.wav","-c:a","libmp3lame","-b:a","96k","-ac","1","-ar","48000","-map_metadata","-1","-id3v2_version","0","-write_xing","1",f"{OUT}/{name}.mp3"],check=True)
    I2,TP2=lufs(f"{OUT}/{name}.mp3")
    report[name]=dict(source=c["file"],start_s=round(c["from"]+s,1),loop_s=c["len"],samples=n,pad_s=PAD,lufs=round(I2,1),true_peak_dbtp=round(TP2,1),bytes=os.path.getsize(f"{OUT}/{name}.mp3"))
    print(name,report[name],flush=True)
json.dump(report,open(f"{OUT}/loops.json","w"),indent=1)
