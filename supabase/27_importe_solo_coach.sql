-- CORDA · Ajuste 27: el importe de la mensualidad y el estado «Pagado» NO los puede cambiar el jugador.
-- Antes, un jugador podía editar desde su navegador el importe de su mes (para pagar menos con tarjeta) o marcarse «Pagado».
-- Ahora, cuando quien escribe una mensualidad (kind = 'fee_month') NO es del staff:
--   · el importe («amount») se queda como lo puso el coach (si no había, no puede ponerlo);
--   · «Pagado» y los datos del pago en línea («paidOnline») solo los pone el coach o el servidor (webhook de Stripe);
--   · el jugador SÍ puede seguir subiendo su comprobante y quedar «En revisión».
-- Es silencioso: no da error; el dato protegido simplemente se conserva. El servidor (webhook) y el SQL Editor no se ven afectados.
-- También da al rol del servidor (service_role) el permiso que necesitan el webhook y crear-pago.
-- Pega todo en Supabase → SQL Editor → New query → Run. Se puede correr más de una vez.

grant select, insert, update on public.items to service_role;
grant select on public.profiles to service_role;

create or replace function public.guard_fee_month()
returns trigger language plpgsql as $$
declare d jsonb := coalesce(new.data, '{}'::jsonb);
begin
  -- Solo se protege lo que escribe una persona que NO es staff. El servidor y el SQL Editor no tienen sesión (auth.uid() es nulo).
  -- Son tres «if» separados a propósito: así is_staff() nunca se consulta sin sesión (el rol del servidor no puede ejecutarla).
  if new.kind <> 'fee_month' then return new; end if;
  if auth.uid() is null then return new; end if;
  if public.is_staff() then return new; end if;

  if tg_op = 'INSERT' then
    d := d - 'amount' - 'paidOnline';
    if d->>'payment' = 'Pagado' then d := d - 'payment'; end if;
  else
    if coalesce(old.data, '{}'::jsonb) ? 'amount' then d := jsonb_set(d, '{amount}', old.data->'amount');
    else d := d - 'amount'; end if;

    if old.data ? 'paidOnline' then d := jsonb_set(d, '{paidOnline}', old.data->'paidOnline');
    else d := d - 'paidOnline'; end if;

    if old.data->>'payment' = 'Pagado' then
      d := jsonb_set(d, '{payment}', '"Pagado"');           -- ya pagado: el jugador no lo puede revertir
    elsif d->>'payment' = 'Pagado' then
      if old.data ? 'payment' then d := jsonb_set(d, '{payment}', old.data->'payment');
      else d := d - 'payment'; end if;                        -- no puede marcarse «Pagado» solo
    end if;
  end if;

  new.data := d;
  return new;
end $$;

drop trigger if exists guard_fee_month on public.items;
create trigger guard_fee_month before insert or update on public.items
  for each row execute function public.guard_fee_month();
