// Your own photo as the board background (0.35.0). The picture is made smaller (longest side up to
// 2560 px, JPEG) and kept on this device only, under PHOTO_KEY: it is far too big for Chrome sync and
// is not sent to Google Drive. The board saves only background:'photo'; a device without the picture
// shows the default background until one is chosen there too.
export const PHOTO_KEY='cabinet-board:photo:v1';
const MAX_SIDE=2560,MAX_LENGTH=3_500_000;

export const isPhoto=value=>typeof value==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(value);

/** Reads an image file into a JPEG data URL small enough to keep. Throws with a readable message. */
export async function preparePhoto(file,{maxSide=MAX_SIDE,maxLength=MAX_LENGTH}={}){
  if(!file||!/^image\//.test(file.type))throw new Error('type');
  const bitmap=await createImageBitmap(file).catch(()=>{throw new Error('decode');});
  try{
    let scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));
    for(let attempt=0;attempt<6;attempt++){
      const w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale));
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      canvas.getContext('2d').drawImage(bitmap,0,0,w,h);
      const url=canvas.toDataURL('image/jpeg',attempt<2?0.86:0.78);
      if(url.length<=maxLength)return url;
      scale*=0.8;
    }
    throw new Error('size');
  }finally{bitmap.close?.();}
}
