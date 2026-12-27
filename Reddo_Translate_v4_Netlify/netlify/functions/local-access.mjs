import {checkWorker,json} from '../../lib/access.mjs';
// A local app requests authorization/accounting before each inference. No translation text is accepted.
export default async req=>{
 if(req.method!=='POST')return json(405,{error:'Method not allowed.'});
 if((await req.text()).length!==0)return json(400,{error:'No request body allowed.'});
 const r=await checkWorker(req,process.env,true);
 return json(r.status,r.status===200?r.worker:{error:r.error});
};
export const config={path:'/api/local-access'};
