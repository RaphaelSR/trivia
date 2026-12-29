-- =============================================================================
-- Migration 0014: history_access_hardening
--
--   1. join_token de games/online_sessions passa a ser definido so pelo servidor.
--   2. Participante vinculado volta a enxergar as partidas de que participou.
--   3. claim_token nao chega aos outros leitores; um link individual respeita
--      a regra de um slot por conta em cada partida.
--   4. Excluir a conta do host (ou uma sessao) nao esbarra mais nos claims.
--   5. Mimica jogada depois do fim entra no historico quando a partida e reenviada.
--
-- Compatibilidade: nenhuma coluna, funcao ou assinatura usada pelo frontend
-- publicado muda, e nenhuma linha existente e reescrita ao aplicar. Pode rodar
-- com o site antigo no ar. Requer 0012. Transacional e idempotente.
-- =============================================================================

begin;

-- Se uma tabela estiver ocupada, desiste sem travar o site. Basta rodar de novo.
set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('private.confirmed_email(uuid)') is null then
    raise exception 'Aplique a migration 0012 antes da 0014';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. join_token definido pelo servidor.
-- Os indices unicos valem por tabela: quem tinha um convite ao vivo conseguia
-- gravar o mesmo token em um jogo proprio (ou o de um jogo em uma sessao propria),
-- bloqueando ou desviando o convite. As RPCs SECURITY DEFINER rodam como dono das
-- tabelas e continuam copiando/girando o token. O valor enviado pelo cliente e
-- ignorado em vez de recusado, para nao quebrar uma escrita legitima.
-- SECURITY INVOKER e essencial: current_user precisa ser o papel do cliente.
-- ---------------------------------------------------------------------------
create or replace function private.protect_join_token()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.join_token := gen_random_uuid();
    else
      new.join_token := old.join_token;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.protect_join_token() from public, anon, authenticated;

drop trigger if exists games_protect_join_token on public.games;
create trigger games_protect_join_token
  before insert or update of join_token on public.games
  for each row execute function private.protect_join_token();

drop trigger if exists online_sessions_protect_join_token on public.online_sessions;
create trigger online_sessions_protect_join_token
  before insert or update of join_token on public.online_sessions
  for each row execute function private.protect_join_token();

-- ---------------------------------------------------------------------------
-- 3. claim_token (antes da 2, que torna as partidas visiveis).
-- RLS filtra linhas, nao colunas, e o frontend publicado le claim_token no mesmo
-- select para host e participante. Entao o leitor que nao e dono recebe apenas as
-- linhas sem token utilizavel: slots vinculados ou com token ja consumido. Os
-- nomes dos slots livres continuam disponiveis em get_game_snapshot.
-- ---------------------------------------------------------------------------
drop policy if exists "game_participants_select_reader" on public.game_participants;
create policy "game_participants_select_reader" on public.game_participants for select
  using (
    public.is_game_owner(game_id)
    or (
      (profile_id is not null or claim_token is null)
      and public.is_game_reader(game_id)
    )
  );

-- O auto-vinculo por e-mail nao anula o token. Ele fica inerte enquanto o slot
-- tem dono; ao desvincular, gira para que uma copia lida antes nao volte a valer.
create or replace function private.rotate_released_claim_token()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.profile_id is not null and new.profile_id is null
    and new.claim_token is not null then
    new.claim_token := gen_random_uuid();
  end if;
  return new;
end;
$$;
revoke all on function private.rotate_released_claim_token() from public, anon, authenticated;

drop trigger if exists participant_rotate_released_token on public.game_participants;
create trigger participant_rotate_released_token
  before update of profile_id on public.game_participants
  for each row execute function private.rotate_released_claim_token();

-- Mesma assinatura e retorno da 0005, agora com a trava de um slot da 0006.
create or replace function public.claim_participant(p_token uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_game uuid;
begin
  if v_uid is null then
    raise exception 'claim_participant requer usuário autenticado';
  end if;

  select gp.game_id into v_game
  from public.game_participants gp
  where gp.claim_token = p_token and gp.profile_id is null;
  if v_game is null then return null; end if;

  -- Serializa links diferentes da mesma partida abertos ao mesmo tempo.
  perform 1 from public.games g where g.id = v_game for update;

  if exists (
    select 1 from public.game_participants gp
    where gp.game_id = v_game and gp.profile_id = v_uid
  ) then
    raise exception 'ALREADY_CLAIMED_IN_GAME';
  end if;

  v_game := null;
  update public.game_participants
  set profile_id = v_uid,
      claim_token = null
  where claim_token = p_token
    and profile_id is null
  returning game_id into v_game;

  return v_game;
end;
$$;
revoke execute on function public.claim_participant(uuid) from public, anon;
grant execute on function public.claim_participant(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Partidas visiveis para participantes vinculados.
-- Na 0003, o "id" sem qualificacao virava gp.id. O teste direto de dono precisa
-- continuar: em INSERT ... RETURNING a funcao STABLE ainda nao enxerga a linha
-- nova, e sem ele a importacao de partidas falharia. O helper e SECURITY DEFINER,
-- portanto nao ha recursao entre as policies.
-- ---------------------------------------------------------------------------
drop policy if exists "games_select_reader" on public.games;
create policy "games_select_reader" on public.games for select
  using (owner_user_id = auth.uid() or public.is_game_reader(id));

-- ---------------------------------------------------------------------------
-- 4. Exclusao de sessao/conta do host.
-- A FK anula online_session_id; um claim que nunca chegou a um jogo ficava sem
-- escopo e violava participant_claims_has_scope, abortando a exclusao inteira.
-- Esse claim nao aponta para mais nada e sai junto com a sessao. Claims ja
-- copiados para um jogo seguem preservados pela FK.
-- ---------------------------------------------------------------------------
create or replace function private.delete_orphan_live_claims()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.participant_claims
  where online_session_id = old.id and game_id is null;
  return old;
end;
$$;
revoke all on function private.delete_orphan_live_claims() from public, anon, authenticated;

drop trigger if exists online_sessions_delete_orphan_claims on public.online_sessions;
create trigger online_sessions_delete_orphan_claims
  before delete on public.online_sessions
  for each row execute function private.delete_orphan_live_claims();

-- ---------------------------------------------------------------------------
-- 5. Mimicas pos-jogo.
-- So acrescenta. A partida enviada precisa ser continuacao da salva: todas as
-- cartas pontuadas e todas as mimicas ja gravadas tem de estar no envio. Um reset
-- ou "desfazer" mantem o mesmo TriviaSession.id, e nesses casos nada muda.
-- Devolve quantas mimicas foram acrescentadas. O snapshot bruto fica como esta.
-- ---------------------------------------------------------------------------
create or replace function private.append_postgame_mimica(p_game_id uuid, p jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_events   jsonb := p->'events';
  v_missing  integer;
  v_new      jsonb;
  v_event    jsonb;
  v_event_id uuid;
begin
  if jsonb_typeof(v_events) is distinct from 'array' then return 0; end if;

  -- Sem nenhuma carta pontuada nao ha como provar que e a mesma partida.
  if not exists (
    select 1 from public.score_events se
    where se.game_id = p_game_id and se.type = 'trivia' and not se.voided
  ) then return 0; end if;

  -- A folga de 2s acompanha SAME_MOVE_WINDOW_MS do frontend: versoes diferentes
  -- podem escolher horarios vizinhos para a mesma jogada.
  if exists (
    select 1
    from public.score_events se
    join public.game_questions q on q.id = se.question_id
    where se.game_id = p_game_id and se.type = 'trivia' and not se.voided
      and not exists (
        select 1 from jsonb_array_elements(v_events) e
        where e->>'type' = 'trivia'
          and e->>'question_client' = q.client_id
          and abs(extract(epoch from
            (e->>'occurred_at')::timestamptz - se.occurred_at)) <= 2
      )
  ) then return 0; end if;

  -- O envio nao traz id do evento; a identidade e a jogada inteira. "n" separa
  -- repeticoes identicas. O participante creditado fica fora da chave porque o
  -- frontend antigo e o novo o preenchem de formas diferentes.
  with enviados as (
    select e.evento, e.ord, k.chave,
           row_number() over (partition by k.chave order by e.ord) as n
    from jsonb_array_elements(v_events) with ordinality as e(evento, ord)
    cross join lateral (
      select jsonb_build_array(
        e.evento->>'mode',
        (e.evento->>'turn')::int,
        (e.evento->>'round')::int,
        extract(epoch from (e.evento->>'occurred_at')::timestamptz),
        (select gp.client_id from public.game_participants gp
          where gp.game_id = p_game_id and gp.client_id = e.evento->>'actor_client'),
        (select jsonb_agg(jsonb_build_array(r->>'team_client', round((r->>'points')::numeric)::int)
                          order by r->>'team_client', round((r->>'points')::numeric)::int)
          from jsonb_array_elements(coalesce(e.evento->'recipients', '[]'::jsonb)) r)
      ) as chave
    ) k
    where e.evento->>'type' = 'mimica'
  ), salvos as (
    select k.chave, row_number() over (partition by k.chave order by se.id) as n
    from public.score_events se
    cross join lateral (
      select jsonb_build_array(
        se.mode, se.turn_number, se.round_number,
        extract(epoch from se.occurred_at),
        (select gp.client_id from public.game_participants gp
          where gp.id = se.actor_participant_id),
        (select jsonb_agg(jsonb_build_array(gt.client_id, r.points)
                          order by gt.client_id, r.points)
          from public.score_event_recipients r
          join public.game_teams gt on gt.id = r.team_id
          where r.event_id = se.id)
      ) as chave
    ) k
    where se.game_id = p_game_id and se.type = 'mimica'
  )
  select count(*) filter (where e.chave is null),
         coalesce(jsonb_agg(e.evento order by e.ord) filter (where s.chave is null), '[]'::jsonb)
  into v_missing, v_new
  from salvos s
  full join enviados e on e.chave = s.chave and e.n = s.n;

  if v_missing > 0 or v_new = '[]'::jsonb then return 0; end if;

  -- Time criado depois do fim nao existe no historico: nao grava pela metade.
  if exists (
    select 1
    from jsonb_array_elements(v_new) e,
         jsonb_array_elements(coalesce(e->'recipients', '[]'::jsonb)) r
    where not exists (
      select 1 from public.game_teams gt
      where gt.game_id = p_game_id and gt.client_id = r->>'team_client'
    )
  ) then return 0; end if;

  for v_event in select * from jsonb_array_elements(v_new) loop
    insert into public.score_events
      (game_id, type, mode, turn_number, round_number,
       actor_participant_id, voided, void_reason, occurred_at)
    values (
      p_game_id, 'mimica', v_event->>'mode',
      (v_event->>'turn')::int, (v_event->>'round')::int,
      (select gp.id from public.game_participants gp
        where gp.game_id = p_game_id and gp.client_id = v_event->>'actor_client'),
      coalesce((v_event->>'voided')::boolean, false),
      v_event->>'void_reason',
      (v_event->>'occurred_at')::timestamptz
    )
    returning id into v_event_id;

    insert into public.score_event_recipients (event_id, team_id, participant_id, points)
    select v_event_id, gt.id, gp.id, round((r->>'points')::numeric)::int
    from jsonb_array_elements(coalesce(v_event->'recipients', '[]'::jsonb)) r
    join public.game_teams gt
      on gt.game_id = p_game_id and gt.client_id = r->>'team_client'
    left join public.game_participants gp
      on gp.game_id = p_game_id and gp.client_id = r->>'participant_client';
  end loop;

  -- Soma so o que entrou, mantendo placar = eventos registrados.
  update public.game_teams gt
  set final_score = gt.final_score + novo.points
  from (
    select r->>'team_client' as client_id,
           sum(round((r->>'points')::numeric)::int)::int as points
    from jsonb_array_elements(v_new) e,
         jsonb_array_elements(coalesce(e->'recipients', '[]'::jsonb)) r
    group by 1
  ) novo
  where gt.game_id = p_game_id and gt.client_id = novo.client_id;

  -- Mesma regra do frontend: empate no topo fica sem vencedor.
  update public.games g
  set winner_team_id = (
        select case when count(*) = 1 then (array_agg(gt.id))[1] end
        from public.game_teams gt
        where gt.game_id = p_game_id
          and gt.final_score = (
            select max(t.final_score) from public.game_teams t where t.game_id = p_game_id
          )
      ),
      ended_at = greatest(g.ended_at, (
        select max((e->>'occurred_at')::timestamptz) from jsonb_array_elements(v_new) e
      ))
  where g.id = p_game_id;

  return jsonb_array_length(v_new);
end;
$$;
revoke all on function private.append_postgame_mimica(uuid, jsonb) from public, anon, authenticated;

-- Copia da 0009 com o reenvio tratado. O jogo e sempre buscado por auth.uid(),
-- entao somente o dono acrescenta, sob o mesmo lock transacional.
create or replace function public.create_game_normalized_idempotent(
  p jsonb,
  p_session_client_id text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_game_id uuid;
  v_online_session_id uuid;
  v_join_token uuid;
begin
  if v_uid is null then
    raise exception 'create_game_normalized_idempotent requer usuario autenticado';
  end if;

  if nullif(trim(p_session_client_id), '') is null then
    raise exception 'INVALID_SESSION';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(v_uid::text || ':' || p_session_client_id, 0)
  );

  select g.id into v_game_id
  from public.games g
  where g.owner_user_id = v_uid
    and g.source_session_id = p_session_client_id;

  if v_game_id is not null then
    -- Unica diferenca em relacao a 0009: o reenvio acrescenta mimicas novas.
    perform private.append_postgame_mimica(v_game_id, p);
    return v_game_id;
  end if;

  select os.id, os.join_token
  into v_online_session_id, v_join_token
  from public.online_sessions os
  where os.user_id = v_uid
    and os.status = 'active'
    and os.session->>'id' = p_session_client_id
  for update;

  if v_online_session_id is not null then
    if exists (
      select 1
      from public.online_sessions os
      where os.id = v_online_session_id
        and os.invite_session_id is distinct from p_session_client_id
    ) then
      update public.participant_claims pc
      set online_session_id = null
      where pc.online_session_id = v_online_session_id
        and pc.game_id is not null;
    end if;

    update public.online_sessions os
    set invite_session_id = p_session_client_id,
        join_token = case
          when os.invite_session_id is distinct from p_session_client_id
            then gen_random_uuid()
          else os.join_token
        end
    where os.id = v_online_session_id
    returning os.join_token into v_join_token;

    -- Claims de slots removidos nao atravessam para o historico.
    update public.participant_claims pc
    set status = 'revoked',
        revoked_at = now(),
        revoked_by = v_uid
    where pc.online_session_id = v_online_session_id
      and pc.status = 'active'
      and not exists (
        select 1
        from public.online_sessions os,
             jsonb_array_elements(coalesce(os.session->'participants', '[]'::jsonb)) participant
        where os.id = v_online_session_id
          and participant->>'id' = pc.participant_client_id
      );
  end if;

  -- Chamada deliberada da RPC 0005, sem alterar sua assinatura/comportamento.
  v_game_id := public.create_game_normalized(p);

  update public.games g
  set source_session_id = p_session_client_id,
      join_token = coalesce(v_join_token, g.join_token)
  where g.id = v_game_id
    and g.owner_user_id = v_uid;

  if v_online_session_id is not null then
    update public.game_participants gp
    set profile_id = pc.profile_id,
        claim_token = null
    from public.participant_claims pc
    where gp.game_id = v_game_id
      and gp.client_id = pc.participant_client_id
      and pc.online_session_id = v_online_session_id
      and pc.status = 'active'
      and gp.profile_id is null;

    update public.participant_claims pc
    set game_id = v_game_id,
        game_participant_id = gp.id
    from public.game_participants gp
    where pc.online_session_id = v_online_session_id
      and pc.status = 'active'
      and gp.game_id = v_game_id
      and gp.client_id = pc.participant_client_id;
  end if;

  return v_game_id;
end;
$$;

revoke execute on function public.create_game_normalized_idempotent(jsonb, text) from public, anon;
grant execute on function public.create_game_normalized_idempotent(jsonb, text) to authenticated;

commit;
