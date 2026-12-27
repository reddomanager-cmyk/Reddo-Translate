import {analyze} from '../../lib/api.mjs';
export default req=>analyze(req);
export const config={path:'/api/analyze'};
