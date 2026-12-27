import {workerLogin} from '../../lib/access.mjs';
export default req=>workerLogin(req);
export const config={path:'/api/access'};
