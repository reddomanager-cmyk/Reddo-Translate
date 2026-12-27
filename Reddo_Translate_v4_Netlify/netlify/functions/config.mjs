import {ready,json} from '../../lib/access.mjs';
import {languages} from '../../lib/dialects.mjs';
import {model} from '../../lib/prepare.mjs';
export default req=>req.method==='GET'?json(200,{ready:ready(process.env),provider:'local-ollama',model,languages:Object.entries(languages).map(([id,[name]])=>({id,name}))}):json(405,{error:'Method not allowed.'});
export const config={path:'/api/config'};
