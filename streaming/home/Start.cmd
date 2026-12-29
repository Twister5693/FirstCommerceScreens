@echo off
cd /d "%~dp0"
title First Commerce - Close to stop home feed
if not exist ffmpeg.exe (
echo Put AutoTest.cmd beside ffmpeg.exe in your extracted HomeTest folder.
pause
exit /b 1
)
copy /y "%WINDIR%\Fonts\arial.ttf" arial.ttf >nul
echo Open Test home feed on ONE screen in your portal. Close this window to stop.
:again
ffmpeg.exe -hide_banner -loglevel warning -re -f lavfi -i "testsrc2=size=1280x720:rate=30" -f lavfi -i "sine=frequency=800:sample_rate=48000" -af "volume='if(lt(mod(t,1),0.10),0.4,0)':eval=frame" -vf "drawbox=x=0:y=240:w=1280:h=240:color=0x0f2741:t=fill,drawtext=fontfile=arial.ttf:text='FIRST COMMERCE   /   HOME TEST':fontcolor=white:fontsize=32:x=(w-tw)/2:y=276,drawtext=fontfile=arial.ttf:text='%%{localtime}':fontcolor=white:fontsize=72:x=(w-tw)/2:y=346,drawbox=x=0:y=0:w=iw:h=ih:color=white:t=5" -c:v libvpx -deadline realtime -cpu-used 8 -threads 4 -b:v 2000k -g 15 -c:a libopus -b:a 96k -cluster_time_limit 200 -flush_packets 1 -f webm -listen 1 -content_type video/webm http://127.0.0.1:18891/live.webm
timeout /t 2 /nobreak >nul
goto again
