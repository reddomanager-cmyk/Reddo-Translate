import {companyAdmin} from '../../lib/company.mjs';
export default req=>companyAdmin(req);
export const config={path:'/api/company-profiles'};
