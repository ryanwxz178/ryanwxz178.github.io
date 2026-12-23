// Optional local soundtrack. No microphone, speech service or voice synthesis.
(() => {
'use strict';
const choices=['video/mp4;codecs=avc1.42001E,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm'];
const mime=window.MediaRecorder && HTMLCanvasElement.prototype.captureStream &&
  choices.find(type=>MediaRecorder.isTypeSupported(type));
const type=mime?.split(';')[0], extension=type?.split('/')[1];
async function read(file,fail,t) {
  if (!file || !file.size || file.size>12*1024*1024 || file.type && !file.type.startsWith('audio/'))
    fail(t('请选择 12 MB 以内的音频文件。','Choose one audio file up to 12 MB.'));
  // Check duration before uncompressing an arbitrary recording into PCM.
  const url=URL.createObjectURL(file),audio=new Audio();
  let timer,buffer;
  const invalid=t('请选择浏览器能读取的 0.5 至 15 秒音频。','Choose a playable audio clip between 0.5 and 15 seconds.');
  try {
    await new Promise((resolve,reject)=>{
      timer=setTimeout(reject,7000);audio.preload='metadata';
      audio.onloadedmetadata=resolve;audio.onerror=reject;audio.src=url;
    });
    if(!(audio.duration>=.49 && audio.duration<=15.06))fail(invalid);
    const decoder=new OfflineAudioContext(1,1,44100);
    buffer=await decoder.decodeAudioData(await file.arrayBuffer());
    if(!(buffer.duration>=.49 && buffer.duration<=15.06))fail(invalid);
  } catch {fail(invalid);}
  finally {
    clearTimeout(timer);audio.onloadedmetadata=audio.onerror=null;audio.removeAttribute('src');
    audio.load();URL.revokeObjectURL(url);
  }
  // A short RMS envelope controls jaw opening. A slow release avoids chattering on individual samples.
  const step=Math.round(buffer.sampleRate/60),levels=[];
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  for(let i=0;i<buffer.length;i+=step) {
    let energy=0;
    const end=Math.min(i+step,buffer.length);
    for(const channel of channels)for(let j=i;j<end;j++)energy+=channel[j]*channel[j];
    levels.push(Math.sqrt(energy/((end-i)*channels.length)));
  }
  const peak=Math.max(...levels);
  if(!(peak>.0001))fail(t('没有检测到声音，请换一段配音。','No sound detected. Try a different recording.'));
  const ref=Math.max(.25*peak,levels.slice().sort((a,b)=>a-b)[Math.floor(levels.length*.96)]);
  let last=0;
  for(let i=0;i<levels.length;i++){
    const target=Math.min(1,Math.max(0,levels[i]/ref-.04)**.75);
    last+= (target-last)*(target>last?.65:.26);levels[i]=last;
  }
  return {buffer,levels};
}
const duration=state=>state.clip==='voice'?state.voice.buffer.duration:3;
function playback(voice,offset) {
  const context=new AudioContext(),source=context.createBufferSource();
  source.buffer=voice.buffer;source.loop=true;source.connect(context.destination);source.start(0,offset);
  return {time:()=>context.currentTime+offset,stop:()=>{source.stop();source.disconnect();context.close();}};
}
async function video(g,state,message,t) {
  const canvas=AvatarRender.canvas(512,512),draw=AvatarRender.renderer(canvas);
  const settings=state.scene==='clear'?{...state,scene:'white'}:state;
  const render=frac=>draw(g,AvatarExport.frame(settings,frac));
  render(0);
  const length=duration(state),chunks=[],stream=canvas.captureStream(24);
  let recorder,source,context,raf,timer,visibility;
  try {
    if(state.clip==='voice') {
      context=new AudioContext();
      const destination=context.createMediaStreamDestination();
      source=context.createBufferSource();source.buffer=state.voice.buffer;source.connect(destination);
      stream.addTrack(destination.stream.getAudioTracks()[0]);
      await context.resume();
    }
    recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3000000});
    await new Promise((resolve,reject)=>{
      let complete=false;
      recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
      recorder.onerror=reject;
      recorder.onstop=()=>complete && chunks.length?resolve():reject();
      visibility=()=>{if(document.hidden)reject();};
      document.addEventListener('visibilitychange',visibility);
      timer=setTimeout(reject,length*1000+4500);
      recorder.start();
      const now=()=>context?context.currentTime:performance.now()/1000;
      const start=now();
      source?.start();
      let previous=-1,frames=0;
      function tick() {
        if(recorder.state!=='recording')return;
        const progress=Math.min(1,(now()-start)/length);
        if(progress*length-previous>=.035 || progress>=1){
          render(progress);previous=progress*length;frames++;
          message(t('正在录制，请留在此页 ','Recording. Keep this tab visible ')+Math.round(100*progress)+'%');
        }
        if(progress<1)raf=requestAnimationFrame(tick);
        else {complete=frames>2;recorder.stop();}
      }
      tick();
    });
    return new Blob(chunks,{type});
  } catch {
    throw Error(t('录制中断或浏览器不支持此格式。请保持页面可见，或改为导出 GIF。','Recording stopped or is unsupported. Keep this tab visible or export a GIF.'));
  } finally {
    clearTimeout(timer);cancelAnimationFrame(raf);
    if(visibility)document.removeEventListener('visibilitychange',visibility);
    if(recorder?.state==='recording')recorder.stop();
    for(const track of stream.getTracks())track.stop();
    source?.disconnect();
    if(context)await context.close();
  }
}
window.AvatarAudio={read,playback,video,extension,duration};
})();
