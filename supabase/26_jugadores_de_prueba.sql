-- CORDA · Jugadores y coaches de ejemplo PERMANENTES para la academia «CORDA Pruebas».
-- Antes los jugadores de ejemplo vivían solo en el navegador y se borraban al sincronizar.
-- Esto crea cuentas reales (sin contraseña: nadie puede entrar con ellas) en la academia «CORDA Pruebas»,
-- para que existan en la nube. Después, en la app, «Cargar datos de ejemplo» les pone asistencia, notas y mensualidades.
-- Solo toca la academia «CORDA Pruebas». No toca Mouratoglou. Se puede correr más de una vez.
-- Pega todo en Supabase → SQL Editor → New query → Run.

do $$
declare
  acad uuid := (select id from public.academies where name = 'CORDA Pruebas');
  p record;
  uid uuid;
  mid text;
begin
  if acad is null then
    raise exception 'Primero corre 25_academia_de_pruebas.sql (no existe la academia CORDA Pruebas).';
  end if;

  for p in
    select * from (values
      ('Coach Ana López','Coach'),('Coach Luis Medina','Coach'),
      ('Mateo Ruiz','Jugador'),('Sofía Pérez','Jugador'),('Diego Hernández','Jugador'),('Valentina Cruz','Jugador'),
      ('Emiliano Torres','Jugador'),('Camila Ortega','Jugador'),('Santiago Vega','Jugador'),('Renata Flores','Jugador'),
      ('Leonardo Núñez','Jugador'),('Isabella Mora','Jugador'),('Andrés Salazar','Jugador'),('Ximena Ibarra','Jugador')
    ) as t(nombre, rol)
  loop
    mid := md5('corda-pruebas-' || p.nombre);
    -- Si ya existe un perfil con ese memberId en la academia, no se repite.
    if exists (select 1 from public.profiles where academy_id = acad and details->>'memberId' = mid) then
      continue;
    end if;

    uid := gen_random_uuid();
    -- Se crea como «Jugador» sin código: el registro normal no exige código a jugadores. El rol real se pone abajo.
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
      'pruebas+' || substr(mid, 1, 12) || '@ejemplo.invalid',
      crypt(gen_random_uuid()::text, gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('role', 'Jugador', 'name', p.nombre),
      now(), now()
    );

    update public.profiles set
      name = p.nombre,
      role = p.rol::public.corda_role,
      academy_id = acad,
      approved = true,
      details = jsonb_build_object(
        'memberId', mid,
        'profile', jsonb_build_object('name', p.nombre, 'academy', 'CORDA Pruebas', 'memberId', mid)
      )
    where id = uid;
  end loop;
end $$;

-- Revisa: debe mostrar 14 filas (2 coaches y 12 jugadores).
select name, role, approved, details->>'memberId' as member_id
from public.profiles
where academy_id = (select id from public.academies where name = 'CORDA Pruebas')
order by role, name;

-- Para borrar todo y empezar de cero (solo ejemplos; no toca a las personas reales de la academia):
--   delete from auth.users where email like 'pruebas+%@ejemplo.invalid';
--   delete from public.items where academy_id = (select id from public.academies where name = 'CORDA Pruebas');
