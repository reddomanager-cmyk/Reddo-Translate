import {profiles} from '../../lib/profiles.mjs';
export default req=>profiles(req);
export const config={path:'/api/profiles'};
