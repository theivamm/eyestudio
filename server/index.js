import express from 'express';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createClient} from '@supabase/supabase-js';

const app=express();
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist');
const SUPER_ADMIN_EMAIL = 'mauroivanmedel@gmail.com';
const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
const admin = supabaseUrl && serviceKey ? createClient(supabaseUrl, serviceKey, {auth:{persistSession:false,autoRefreshToken:false}}) : null;

app.disable('x-powered-by');
app.use(express.json({limit:'32kb'}));
app.use((req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('X-Frame-Options','DENY');next()});

async function requireSuperAdmin(req,res,next){
  try{
    if(!admin) return res.status(503).json({error:'Servicio de administración no configurado.'});
    const token = String(req.headers.authorization||'').replace(/^Bearer\s+/i,'').trim();
    if(!token) return res.status(401).json({error:'Sesión requerida.'});
    const {data,error} = await admin.auth.getUser(token);
    if(error || !data?.user) return res.status(401).json({error:'Sesión inválida.'});
    if(String(data.user.email||'').toLowerCase() !== SUPER_ADMIN_EMAIL) return res.status(403).json({error:'Acceso reservado para super admin.'});
    req.adminUser = data.user;
    next();
  }catch(e){
    return res.status(500).json({error:'No se pudo validar la sesión.'});
  }
}

app.get('/api/health',(_req,res)=>res.json({status:'ok',service:'EY! Streaming'}));

app.get('/api/admin/users', requireSuperAdmin, async (_req,res)=>{
  const {data,error} = await admin.auth.admin.listUsers({page:1, perPage:1000});
  if(error) return res.status(500).json({error:error.message});
  const users = (data?.users||[]).map(u=>({id:u.id,email:u.email,created_at:u.created_at,last_sign_in_at:u.last_sign_in_at,user_metadata:u.user_metadata||{}})).sort((a,b)=>String(a.email||'').localeCompare(String(b.email||'')));
  res.json({users});
});

app.post('/api/admin/users', requireSuperAdmin, async (req,res)=>{
  const username = String(req.body?.username||'').trim();
  const password = String(req.body?.password||'');
  const full_name = String(req.body?.full_name||'').trim();
  if(!username) return res.status(400).json({error:'Nombre de usuario requerido.'});
  if(password.length < 8) return res.status(400).json({error:'La contraseña debe tener al menos 8 caracteres.'});
  if(username === SUPER_ADMIN_EMAIL) return res.status(403).json({error:'No se puede crear el super administrador desde acá.'});
  const email = `${username.replace(/\s+/g,'_').toLowerCase()}@eystreaming.local`;
  const {data,error} = await admin.auth.admin.createUser({email, password, user_metadata: {full_name, username}});
  if(error) return res.status(500).json({error:error&&error.message?error.message:String(error)});
  res.json({ok:true,user:{id:data.user.id,email:data.user.email,full_name,username}});
});

app.delete('/api/admin/users/:id', requireSuperAdmin, async (req,res)=>{
  const id = String(req.params.id||'');
  if(!id) return res.status(400).json({error:'Usuario inválido.'});
  const token = String(req.headers.authorization||'').replace(/^Bearer\s+/i,'').trim();
  const {data: me} = await admin.auth.getUser(token);
  if(String(me?.user?.id||'').toLowerCase() === id.toLowerCase()) return res.status(403).json({error:'No te puedes eliminar a ti mismo.'});
  const {data: users} = await admin.auth.admin.listUsers({page:1, perPage:1000});
  const target = (users?.users||[]).find(u=>u.id===id);
  if(target && String(target.email||'').toLowerCase() === SUPER_ADMIN_EMAIL) return res.status(403).json({error:'No se puede eliminar el super administrador.'});
  const {error} = await admin.auth.admin.deleteUser(id);
  if(error) return res.status(500).json({error:error.message});
  res.json({ok:true});
});

app.post('/api/admin/users/:id/password', requireSuperAdmin, async (req,res)=>{
  const password = String(req.body?.password||'');
  if(password.length < 8) return res.status(400).json({error:'La contraseña debe tener al menos 8 caracteres.'});
  const id = String(req.params.id||'');
  if(!id) return res.status(400).json({error:'Usuario inválido.'});
  const {data,error} = await admin.auth.admin.updateUserById(id,{password});
  if(error) return res.status(500).json({error:error.message});
  res.json({ok:true,user:{id:data.user.id,email:data.user.email}});
});

app.use(express.static(root));
app.get('/{*path}',(_req,res)=>res.sendFile(path.join(root,'index.html')));
app.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log(`EY! Streaming: http://localhost:${process.env.PORT||3000}`));
