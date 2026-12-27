export default ()=>Response.json({error:'Use the local engine on the Reddo website.'},{status:410,headers:{'Cache-Control':'no-store'}});
export const config={path:'/api/translate'};
