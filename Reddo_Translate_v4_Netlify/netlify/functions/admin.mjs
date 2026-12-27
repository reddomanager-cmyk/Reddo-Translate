import {admin} from '../../lib/access.mjs';
export default req=>admin(req);
export const config={path:'/api/admin'};
