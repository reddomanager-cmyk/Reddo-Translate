import {translate} from '../../lib/api.mjs';
export default req=>translate(req);
export const config={path:'/api/translate'};
