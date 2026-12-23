#!/bin/sh
# Film only the changed seconds and keep the rest of the earlier film.   sh tools/video/join.sh   (inside heavy_lock)
set -e
o=out/video8/signfont_silent.mp4; d=out/video9
node tools/video/render.mjs span 0 17 $d/a.mp4 & p1=$!
(node tools/video/render.mjs span 115 124 $d/b.mp4 && node tools/video/render.mjs span 163 170 $d/c.mp4) & p2=$!
wait $p1; wait $p2
ffmpeg -y -loglevel error -i $d/a.mp4 -i $o -i $d/b.mp4 -i $d/c.mp4 -filter_complex "[1:v]split[x][y];[x]trim=start_frame=510:end_frame=3450,setpts=PTS-STARTPTS[m];[y]trim=start_frame=3720:end_frame=4890,setpts=PTS-STARTPTS[n];[0:v][m][2:v][n][3:v]concat=n=5:v=1[v]" -map "[v]" -r 30 -c:v libx264 -preset fast -crf 17 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart $d/signfont_silent.mp4
