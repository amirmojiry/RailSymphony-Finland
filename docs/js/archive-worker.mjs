import {importDay} from './archive-import.mjs';
self.onmessage=async({data})=>{
  try{
    const day=await importDay(data.files,data.date,data.seconds,progress=>self.postMessage({kind:'progress',...progress}));
    self.postMessage({kind:'done',day});
  }catch(e){self.postMessage({kind:'error',message:e instanceof Error?e.message:'Archive import failed.'});}
};
