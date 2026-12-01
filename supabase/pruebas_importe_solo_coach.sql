-- CORDA · PRUEBAS del ajuste 27 (importe y «Pagado» solo del coach). No cambia nada: con personas inventadas,
-- comprueba que un jugador no puede cambiar su importe ni marcarse «Pagado», que el coach y el servidor sí,
-- y que el jugador sí puede subir su comprobante. Termina SIEMPRE con un «ERROR» rojo con el reporte (es lo esperado:
-- así se deshace todo). Pega todo en Supabase → SQL Editor → New query → Run.
do $$
declare
  nil constant uuid := '00000000-0000-0000-0000-000000000000';
  aid uuid; id_c uuid := gen_random_uuid(); id_p uuid := gen_random_uuid();
  got text; res jsonb := '[]'::jsonb; rep text := ''; good int := 0; bad int := 0; x jsonb;
begin
  insert into public.academies (name) values ('ZZ_TEST_FEE') returning id into aid;
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data) values
    (id_c, nil, 'authenticated', 'authenticated', 'zz-fc@prueba.invalid', '{"role":"Jugador"}'),
    (id_p, nil, 'authenticated', 'authenticated', 'zz-fp@prueba.invalid', '{"role":"Jugador"}');
  update public.profiles set role='Coach',   academy_id=aid, approved=true, name='Coach F',   details='{"memberId":"tfc"}' where id=id_c;
  update public.profiles set role='Jugador', academy_id=aid, approved=true, name='Jugador F', details='{"memberId":"tfp","profile":{}}' where id=id_p;

  -- El coach fija el importe de diciembre.
  reset role; perform set_config('request.jwt.claims', json_build_object('sub',id_c,'email','zz-fc@prueba.invalid','role','authenticated')::text, true); set local role authenticated;
  insert into public.items (academy_id, member_id, kind, key, data) values (aid,'tfp','fee_month','2026-12','{"amount":"200"}');
  got := (select data->>'amount' from public.items where academy_id=aid and key='2026-12');
  res := res || jsonb_build_array(jsonb_build_array('Coach SÍ fija el importe', '200', got));

  -- El jugador intenta bajarse el importe y marcarse pagado.
  reset role; perform set_config('request.jwt.claims', json_build_object('sub',id_p,'email','zz-fp@prueba.invalid','role','authenticated')::text, true); set local role authenticated;
  update public.items set data = '{"amount":"1","payment":"Pagado"}' where academy_id=aid and key='2026-12';
  got := (select data->>'amount' from public.items where academy_id=aid and key='2026-12');
  res := res || jsonb_build_array(jsonb_build_array('Jugador NO puede cambiar el importe', '200', got));
  got := coalesce((select data->>'payment' from public.items where academy_id=aid and key='2026-12'), 'sin estado');
  res := res || jsonb_build_array(jsonb_build_array('Jugador NO puede marcarse «Pagado»', 'sin estado', got));

  update public.items set data = '{"amount":"200","payment":"En revisión","receipt":{"name":"c.jpg"}}' where academy_id=aid and key='2026-12';
  got := (select data->>'payment' from public.items where academy_id=aid and key='2026-12');
  res := res || jsonb_build_array(jsonb_build_array('Jugador SÍ puede subir su comprobante («En revisión»)', 'En revisión', got));

  -- Mes nuevo creado por el jugador: no puede poner importe ni «Pagado».
  insert into public.items (academy_id, member_id, kind, key, data) values (aid,'tfp','fee_month','2027-01','{"amount":"1","payment":"Pagado","paidOnline":{"session":"x"}}');
  got := coalesce((select data->>'amount' from public.items where academy_id=aid and key='2027-01'), 'sin importe');
  res := res || jsonb_build_array(jsonb_build_array('Jugador NO puede crear un mes con importe', 'sin importe', got));
  got := coalesce((select data->>'payment' from public.items where academy_id=aid and key='2027-01'), 'sin estado');
  res := res || jsonb_build_array(jsonb_build_array('Jugador NO puede crear un mes ya «Pagado»', 'sin estado', got));
  got := coalesce((select (data ? 'paidOnline')::text from public.items where academy_id=aid and key='2027-01'), 'x');
  res := res || jsonb_build_array(jsonb_build_array('Jugador NO puede inventar un pago en línea', 'false', got));

  -- El servidor (webhook de Stripe) sí marca el pago.
  reset role; perform set_config('request.jwt.claims', '', true);
  update public.items set data = data || '{"payment":"Pagado","paidOnline":{"session":"cs_test_1"}}' where academy_id=aid and key='2026-12';
  got := (select data->>'payment' from public.items where academy_id=aid and key='2026-12');
  res := res || jsonb_build_array(jsonb_build_array('El servidor SÍ marca «Pagado»', 'Pagado', got));

  -- El jugador no puede revertirlo ni borrar el dato del pago.
  reset role; perform set_config('request.jwt.claims', json_build_object('sub',id_p,'email','zz-fp@prueba.invalid','role','authenticated')::text, true); set local role authenticated;
  update public.items set data = '{"amount":"200","payment":"Pendiente"}' where academy_id=aid and key='2026-12';
  got := (select data->>'payment' from public.items where academy_id=aid and key='2026-12');
  res := res || jsonb_build_array(jsonb_build_array('Jugador NO puede revertir un «Pagado»', 'Pagado', got));
  got := (select data->'paidOnline'->>'session' from public.items where academy_id=aid and key='2026-12');
  res := res || jsonb_build_array(jsonb_build_array('Jugador NO puede borrar el dato del pago en línea', 'cs_test_1', got));

  -- El coach sí puede cambiar el importe.
  reset role; perform set_config('request.jwt.claims', json_build_object('sub',id_c,'email','zz-fc@prueba.invalid','role','authenticated')::text, true); set local role authenticated;
  update public.items set data = data || '{"amount":"300"}' where academy_id=aid and key='2026-12';
  got := (select data->>'amount' from public.items where academy_id=aid and key='2026-12');
  res := res || jsonb_build_array(jsonb_build_array('Coach SÍ puede cambiar el importe', '300', got));

  reset role; perform set_config('request.jwt.claims', '', true);
  for x in select value from jsonb_array_elements(res) loop
    if (x->>1) = (x->>2) then good := good + 1; rep := rep || E'\n  ok     ' || (x->>0);
    else bad := bad + 1; rep := rep || E'\n  FALLA  ' || (x->>0) || ' (esperado: ' || (x->>1) || ', salió: ' || (x->>2) || ')'; end if;
  end loop;
  raise exception E'\n\nPRUEBAS DE IMPORTE: % bien, % fallaron.%\n\n(Este ERROR es normal: deshace todo y no deja datos de prueba.)', good, bad, rep;
end $$;
