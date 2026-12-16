import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405, headers: corsHeaders });

  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authorization = request.headers.get('Authorization');
    if (!authorization) return Response.json({ error: 'Authentication required' }, { status: 401, headers: corsHeaders });

    const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return Response.json({ error: 'Authentication required' }, { status: 401, headers: corsHeaders });

    const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: roles, error: roleError } = await admin.from('port_control_roles').select('user_id, role').in('role', ['dispatcher', 'pilot']);
    if (roleError) throw roleError;
    const dispatcher = roles?.find((row) => row.role === 'dispatcher');
    const pilot = roles?.find((row) => row.role === 'pilot');
    if (!dispatcher || !pilot || dispatcher.user_id !== userData.user.id) {
      return Response.json({ error: 'Dispatcher access required' }, { status: 403, headers: corsHeaders });
    }

    const body = await request.json();
    if (typeof body.dispatcherPassword !== 'string' || body.dispatcherPassword.length < 8 ||
        typeof body.pilotPassword !== 'string' || body.pilotPassword.length < 8 ||
        body.dispatcherPassword === body.pilotPassword) {
      return Response.json({ error: 'Use two different passwords with at least 8 characters.' }, { status: 400, headers: corsHeaders });
    }

    const { error: pilotError } = await admin.auth.admin.updateUserById(pilot.user_id, { password: body.pilotPassword });
    if (pilotError) throw pilotError;
    const { error: dispatcherError } = await admin.auth.admin.updateUserById(dispatcher.user_id, { password: body.dispatcherPassword });
    if (dispatcherError) throw dispatcherError;

    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (error) {
    console.error('admin-passwords:', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Password update failed.' }, { status: 500, headers: corsHeaders });
  }
});
