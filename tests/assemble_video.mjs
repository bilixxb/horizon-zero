/* Turn screencast frames into a 30 fps H.264 master and mux the original score. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REC = path.join(ROOT, 'tests', 'rec');
const OUT = path.join(ROOT, 'docs', 'video');
fs.mkdirSync(OUT, { recursive: true });
const FF = 'D:/ffmpeg-n8.1-latest-win64-lgpl-8.1/bin/ffmpeg.exe';
const FP = 'D:/ffmpeg-n8.1-latest-win64-lgpl-8.1/bin/ffprobe.exe';
const order = ['00-title', '01-aurelia', '02-verdant', '03-crimson', '04-pelagic', '05-frostspine', '06-supersonic', '07-cockpit', '08-pause', '09-endcard'];
const parts = [];
for (const name of order) {
  const dir = path.join(REC, name);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const fr = meta.frames;
  let list = '';
  for (let i = 0; i < fr.length; i++) {
    const next = i + 1 < fr.length ? fr[i + 1].t : fr[i].t + 0.036;
    let dur = Math.max(0.012, Math.min(0.5, next - fr[i].t));
    list += "file '" + fr[i].file + "'\nduration " + dur.toFixed(4) + "\n";
  }
  if (fr.length) list += "file '" + fr[fr.length - 1].file + "'\n";
  fs.writeFileSync(path.join(dir, 'list.txt'), list);
  const clip = path.join(dir, 'clip.mp4');
  const filters = ['fps=30', 'scale=1280:720:flags=lanczos', 'format=yuv420p'];
  if (name === '00-title') filters.push('fade=t=in:st=0:d=0.65');
  if (name === '09-endcard') filters.push('tpad=stop_mode=clone:stop_duration=2.3', 'fade=t=out:st=8.1:d=1.15');
  execFileSync(FF, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'),
    '-vf', filters.join(','), '-r', '30', '-c:v', 'libopenh264', '-b:v', '7000k', '-maxrate', '9000k', '-bufsize', '10M',
    '-g', '60', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', clip], { stdio: 'inherit' });
  const dur = Number(execFileSync(FP, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', clip], { encoding: 'utf8' }).trim());
  console.log(name, dur.toFixed(2) + 's', fr.length, 'frames');
  parts.push({ name, clip, dur });
}
const listAll = parts.map(p => "file '" + p.clip.replace(/\\/g, '/') + "'").join('\n');
fs.writeFileSync(path.join(REC, 'concat-all.txt'), listAll);
const silent = path.join(REC, 'video-silent.mp4');
execFileSync(FF, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(REC, 'concat-all.txt'), '-c', 'copy', silent], { stdio: 'inherit' });
const total = Number(execFileSync(FP, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', silent], { encoding: 'utf8' }).trim());
console.log('TOTAL', total.toFixed(2) + 's');
const final = path.join(OUT, 'horizon-zero-showcase.mp4');
const music = path.join(OUT, 'music.wav');
const fadeStart = Math.max(0, total - 2.4).toFixed(2);
execFileSync(FF, ['-y', '-loglevel', 'error', '-i', silent, '-i', music,
  '-filter_complex', `[1:a]afade=t=in:st=0:d=0.8,afade=t=out:st=${fadeStart}:d=2.2,volume=1.7[a]`,
  '-map', '0:v:0', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100',
  '-t', total.toFixed(3), '-movflags', '+faststart', '-shortest', final], { stdio: 'inherit' });
// Friendly aliases
fs.copyFileSync(final, path.join(ROOT, 'docs', 'video', 'HORIZON-ZERO-showcase-60s.mp4'));
console.log('Wrote', final);
