import {getConfig} from '../../lib/api.mjs';
export default req=>req.method==='GET'?getConfig():new Response(null,{status:405});
export const config={path:'/api/config'};
