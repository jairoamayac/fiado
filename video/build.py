import subprocess, json
def dur(f): return float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f]))
LEAD=0.6; TAIL=0.7
# (bg slide, vo, app clip (start,end) or None, extra hold)
S=[("title","01",None,0.4),("problem","02",None,0),("idea","03",(1.0,17.4),0),("demo","04",(17.4,43.0),0),
   ("pay","05",(43.0,66.0),0),("arch","06",None,0),("tour","07",(67.4,95.6),0),("markets","08b",(95.6,102.0),0),
   ("safety","11",None,0),("caatinga","09b",None,0),("close","10",None,1.8)]
parts=[]
for i,(bg,vo,clip,hold) in enumerate(S):
    d=round(LEAD+dur(f"vo/{vo}.mp3")+TAIL+hold,3); out=f"part{i:02d}.mp4"
    fade=f"fade=t=in:st=0:d=0.3,fade=t=out:st={d-0.3}:d=0.3"
    a=f"[1:a]adelay={int(LEAD*1000)}|{int(LEAD*1000)},apad,atrim=0:{d},afade=t=out:st={d-0.25}:d=0.25,aformat=sample_rates=48000:channel_layouts=stereo[a]"
    if clip:
        cs,ce=clip; L=ce-cs; sp=L/d
        if sp>=1: v=f"[2:v]trim={cs}:{ce},setpts=(PTS-STARTPTS)/{sp:.4f},scale=434:940:flags=lanczos[ph]"
        else: v=f"[2:v]trim={cs}:{ce},setpts=PTS-STARTPTS,scale=434:940:flags=lanczos,tpad=stop_mode=clone:stop_duration={d-L+0.1}[ph]"
        fc=f"{v};[0:v]tpad=stop_mode=clone:stop_duration={d}[bgv];[bgv][ph]overlay=1290:70:shortest=0[b];[b][3:v]overlay=0:0,trim=0:{d},fps=30,{fade},format=yuv420p[v];{a}"
        ins=["-i",f"anim/{bg}.mp4","-i",f"vo/{vo}.mp3","-i","rec/app.mp4","-loop","1","-t",str(d),"-i","bezel.png"]
    else:
        # gentle push-in on slides
        fc=f"[0:v]tpad=stop_mode=clone:stop_duration={d},trim=0:{d},fps=30,{fade},format=yuv420p[v];{a}"
        ins=["-i",f"anim/{bg}.mp4","-i",f"vo/{vo}.mp3"]
    subprocess.run(["ffmpeg","-loglevel","error","-y",*ins,"-filter_complex",fc,"-map","[v]","-map","[a]","-t",str(d),
        "-c:v","libx264","-crf","17","-preset","medium","-r","30","-c:a","aac","-b:a","192k",out],check=True)
    parts.append(out); print(bg,d)
open("parts.txt","w").write("".join(f"file {p}\n" for p in parts))
subprocess.run(["ffmpeg","-loglevel","error","-y","-f","concat","-i","parts.txt","-c","copy","-movflags","+faststart","fiado-demo.mp4"],check=True)
print("total",dur("fiado-demo.mp4"))
