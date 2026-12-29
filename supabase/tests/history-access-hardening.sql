-- Primeira parte: roda ANTES da 0014, com linhas antigas, e registra cada falha.
-- Depois do marcador: roda com a 0014 aplicada duas vezes.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000011', 'host-a@example.test', now()),
  ('00000000-0000-0000-0000-000000000012', 'player-b@example.test', now()),
  ('00000000-0000-0000-0000-000000000013', 'player-c@example.test', now()),
  ('00000000-0000-0000-0000-000000000014', 'attacker@example.test', now()),
  ('00000000-0000-0000-0000-000000000015', 'host-e@example.test', now()),
  ('00000000-0000-0000-0000-000000000016', 'outsider-f@example.test', now());

insert into public.games (id, owner_user_id, title, source, join_token, source_session_id) values
  ('11000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000011', 'Noite A', 'live', '21000000-0000-0000-0000-000000000001', 'sessao-a'),
  ('11000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000014', 'Jogo do atacante', 'live', '21000000-0000-0000-0000-000000000002', null),
  -- Legado: token de jogo igual ao de uma sessao ao vivo de outra pessoa.
  ('11000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000014', 'Conflito antigo', 'live', '61000000-0000-0000-0000-000000000002', null),
  ('11000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000015', 'Noite E', 'live', '21000000-0000-0000-0000-000000000005', 'sessao-e-antiga');
insert into public.game_teams (id, game_id, client_id, name, "order", final_score) values
  ('71000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', 't1', 'Time 1', 0, 10);
update public.games set winner_team_id = '71000000-0000-0000-0000-000000000001' where id = '11000000-0000-0000-0000-000000000001';
insert into public.game_participants (id, game_id, client_id, display_name, team_id, profile_id, claim_token) values
  ('31000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', 'b', 'B', '71000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000012', null),
  ('31000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000001', 'livre-1', 'Livre 1', null, null, '41000000-0000-0000-0000-000000000002'),
  ('31000000-0000-0000-0000-000000000003', '11000000-0000-0000-0000-000000000001', 'livre-2', 'Livre 2', null, null, '41000000-0000-0000-0000-000000000003'),
  -- Legado: vinculado por e-mail com token intacto, e a mesma conta em dois slots.
  ('31000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000001', 'c-1', 'C 1', null, '00000000-0000-0000-0000-000000000013', '41000000-0000-0000-0000-000000000004'),
  ('31000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000001', 'c-2', 'C 2', null, '00000000-0000-0000-0000-000000000013', null),
  ('31000000-0000-0000-0000-000000000006', '11000000-0000-0000-0000-000000000005', 'b', 'B', null, '00000000-0000-0000-0000-000000000012', null);
insert into public.online_sessions (id, user_id, session, join_token, invite_session_id) values
  ('51000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000011', '{"id":"ao-vivo-a","participants":[{"id":"p1","name":"P1"}],"teams":[]}', '61000000-0000-0000-0000-000000000001', 'ao-vivo-a'),
  ('51000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000016', '{"id":"ao-vivo-f","participants":[],"teams":[]}', '61000000-0000-0000-0000-000000000002', 'ao-vivo-f'),
  ('51000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000015', '{"id":"ao-vivo-e","participants":[{"id":"p1","name":"P1"}],"teams":[]}', '61000000-0000-0000-0000-000000000005', 'ao-vivo-e');
insert into public.participant_claims (id, online_session_id, game_id, game_participant_id, participant_client_id, profile_id, source, status, revoked_at) values
  ('81000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000005', null, null, 'p1', '00000000-0000-0000-0000-000000000016', 'live-qr', 'active', null),
  ('81000000-0000-0000-0000-000000000002', '51000000-0000-0000-0000-000000000005', null, null, 'p2', '00000000-0000-0000-0000-000000000013', 'live-qr', 'revoked', now()),
  ('81000000-0000-0000-0000-000000000003', '51000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000005', '31000000-0000-0000-0000-000000000006', 'b', '00000000-0000-0000-0000-000000000012', 'live-qr', 'active', null);

-- As falhas existem antes da migration (cada prova e desfeita).
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000014","email":"attacker@example.test"}';
update public.games set join_token = '61000000-0000-0000-0000-000000000001' where id = '11000000-0000-0000-0000-000000000002';
select test.assert((select join_token = '61000000-0000-0000-0000-000000000001' from public.games where id = '11000000-0000-0000-0000-000000000002'), 'antes: token de convite alheio podia ser copiado');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","email":"player-b@example.test"}';
select test.expect_error($q$select public.claim_session_participant('61000000-0000-0000-0000-000000000001','p1')$q$, 'INVALID_PARTICIPANT');
select test.assert((select count(*) = 0 from public.games), 'antes: participante vinculado nao via a partida');
select test.assert((select count(*) = 3 from public.game_participants where claim_token is not null), 'antes: participante lia tokens dos outros');
select test.assert(public.claim_participant('41000000-0000-0000-0000-000000000002') is not null, 'antes: a mesma conta tomava um segundo slot');
rollback;
select test.expect_error($q$delete from auth.users where id = '00000000-0000-0000-0000-000000000015'$q$, 'participant_claims_has_scope');

create function test.fingerprint() returns text language sql as $$
  select md5(concat_ws('#',
    (select string_agg(t::text, '|' order by id) from public.games t),
    (select string_agg(t::text, '|' order by id) from public.game_teams t),
    (select string_agg(t::text, '|' order by id) from public.game_participants t),
    (select string_agg(t::text, '|' order by id) from public.online_sessions t),
    (select string_agg(t::text, '|' order by id) from public.participant_claims t)));
$$;
create table test.antes as select test.fingerprint() as valor;

-- === DEPOIS DA 0014 ===
select test.assert((select valor = test.fingerprint() from test.antes), 'aplicar duas vezes nao altera nenhuma linha existente');

-- 1. Tokens de convite.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000014","email":"attacker@example.test"}';
update public.games set title = 'Renomeado', join_token = '61000000-0000-0000-0000-000000000001' where id = '11000000-0000-0000-0000-000000000002';
select test.assert((select title = 'Renomeado' and join_token = '21000000-0000-0000-0000-000000000002' from public.games where id = '11000000-0000-0000-0000-000000000002'), 'update do dono funciona, mas nao troca o token');
insert into public.games (id, owner_user_id, title, join_token) values ('11000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000014', 'Copia', '61000000-0000-0000-0000-000000000001');
select test.assert((select join_token <> '61000000-0000-0000-0000-000000000001' from public.games where id = '11000000-0000-0000-0000-000000000009'), 'insert com token alheio recebe outro token');
insert into public.games (id, owner_user_id, title, join_token) values ('11000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000014', 'Copia', '61000000-0000-0000-0000-000000000001')
  on conflict (id) do update set join_token = '61000000-0000-0000-0000-000000000001';
select test.assert((select join_token <> '61000000-0000-0000-0000-000000000001' from public.games where id = '11000000-0000-0000-0000-000000000009'), 'upsert tambem nao copia o token');
-- Fallback de escrita direta do frontend publicado, e o ataque inverso.
insert into public.online_sessions (user_id, status, title, mode, session, join_token, invite_session_id)
  values ('00000000-0000-0000-0000-000000000014', 'active', 'X', 'cloud', '{"id":"falsa","participants":[]}', '21000000-0000-0000-0000-000000000001', 'falsa');
update public.online_sessions set join_token = '21000000-0000-0000-0000-000000000001', session = '{"id":"falsa","participants":[],"v":2}' where user_id = auth.uid();
select test.assert((select count(*) = 1 from public.online_sessions where join_token <> '21000000-0000-0000-0000-000000000001' and session->>'v' = '2'), 'sessao propria salva sem capturar o convite de um jogo');

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","email":"host-a@example.test"}';
select test.assert((select join_token = '61000000-0000-0000-0000-000000000001' from public.get_my_live_invite('ao-vivo-a')), 'convite do host continua estavel');
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","email":"player-b@example.test"}';
select test.assert(public.claim_session_participant('61000000-0000-0000-0000-000000000001', 'p1')->>'claimId' is not null, 'convidado entra pelo QR');

-- 2 e 3. Leitura do participante, com o mesmo select do frontend publicado.
select test.assert((select count(*) = 2 from public.games), 'participante ve so as partidas de que participou');
select test.assert((select count(*) = 1 from public.game_teams where game_id = '11000000-0000-0000-0000-000000000001'), 'participante le os times');
select test.assert((select count(*) = 0 from public.game_participants where profile_id is null and claim_token is not null), 'participante nao le token utilizavel');
select test.assert((select count(*) = 3 from public.game_participants where game_id = '11000000-0000-0000-0000-000000000001'), 'participante le os slots vinculados');
update public.games set title = 'invadido' where id = '11000000-0000-0000-0000-000000000001';
delete from public.games where id = '11000000-0000-0000-0000-000000000001';
select test.expect_error($q$select public.claim_participant('41000000-0000-0000-0000-000000000002')$q$, 'ALREADY_CLAIMED_IN_GAME');
select test.assert(public.claim_participant('41000000-0000-0000-0000-0000000000ff') is null, 'token desconhecido continua retornando null');

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000016","email":"outsider-f@example.test"}';
select test.assert((select count(*) = 0 from public.games) and (select count(*) = 0 from public.game_participants), 'quem nao participou nao ve nada');
select test.assert(public.claim_participant('41000000-0000-0000-0000-000000000002') = '11000000-0000-0000-0000-000000000001', 'link individual continua funcionando');
select test.assert(public.claim_participant('41000000-0000-0000-0000-000000000002') is null, 'link individual continua de uso unico');
select test.assert((select count(*) = 1 from public.games), 'partida aparece para quem acabou de se vincular');
reset role;
set request.jwt.claims = '';
set role anon;
select test.assert((select count(*) = 0 from public.games) and (select count(*) = 0 from public.game_participants), 'anonimo nao ve nada');
reset role;

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","email":"host-a@example.test"}';
select test.assert((select title = 'Noite A' and join_token = '21000000-0000-0000-0000-000000000001' from public.games where id = '11000000-0000-0000-0000-000000000001'), 'participante nao edita nem exclui; host ve o convite');
select test.assert((select count(*) = 5 from public.game_participants where game_id = '11000000-0000-0000-0000-000000000001'), 'host ve todos os participantes');
select test.assert((select claim_token = '41000000-0000-0000-0000-000000000003' from public.game_participants where client_id = 'livre-2'), 'host continua lendo o token do convite');
update public.game_participants set profile_id = null where id = '31000000-0000-0000-0000-000000000004';
select test.assert((select claim_token is not null and claim_token <> '41000000-0000-0000-0000-000000000004' from public.game_participants where id = '31000000-0000-0000-0000-000000000004'), 'desvincular gira o token que outros leitores viram');

-- Importacao direta: INSERT ... RETURNING sob a nova policy.
create temporary table importada as select public.create_game_normalized('{"game":{"title":"Importada","source":"import"},"teams":[{"client_id":"t","name":"T"}],"participants":[{"client_id":"h","display_name":"H","profile_id":"00000000-0000-0000-0000-000000000011"},{"client_id":"x","display_name":"X","invite_email":"x@example.test"}],"films":[],"questions":[],"events":[]}') as id;
select test.assert((select count(*) = 1 from public.games where id = (select id from importada)), 'importacao do frontend publicado funciona');

-- 5. Mimicas depois do fim.
create function pg_temp.partida(p_extra jsonb, p_carta timestamptz default '2026-01-01T20:00:00Z') returns jsonb language sql as $$
  select jsonb_build_object(
    'game', '{"title":"Final","status":"finished","source":"live","ended_at":"2026-01-01T20:05:00Z"}'::jsonb,
    'snapshot', '{"id":"ao-vivo-a"}'::jsonb,
    'teams', '[{"client_id":"t1","name":"Um","order":0,"final_score":10},{"client_id":"t2","name":"Dois","order":1,"final_score":5}]'::jsonb,
    'participants', '[{"client_id":"p1","display_name":"P1","team_client":"t1"},{"client_id":"p2","display_name":"P2","team_client":"t2"}]'::jsonb,
    'films', '[{"client_id":"f","name":"Filme"}]'::jsonb,
    'questions', '[{"client_id":"q","film_client":"f","points":10,"state":"answered"}]'::jsonb,
    'events', jsonb_build_array(
      jsonb_build_object('type','trivia','question_client','q','actor_client','p1','voided',false,'occurred_at',p_carta,'recipients','[{"team_client":"t1","participant_client":"p1","points":10}]'::jsonb),
      '{"type":"mimica","mode":"steal","turn":2,"round":1,"actor_client":"p1","voided":false,"occurred_at":"2026-01-01T20:05:00.123Z","recipients":[{"team_client":"t2","participant_client":"p1","points":5}]}'::jsonb
    ) || p_extra,
    'winner_client', 't1');
$$;
create function pg_temp.placar() returns text language sql as $$
  select concat_ws(',',
    (select string_agg(t.client_id || '=' || t.final_score || '/' || coalesce((select sum(r.points) from public.score_event_recipients r where r.team_id = t.id), 0), ' ' order by t.client_id) from public.game_teams t where t.game_id = g.id),
    (select count(*) from public.score_events e where e.game_id = g.id),
    (select w.client_id from public.game_teams w where w.id = g.winner_team_id))
  from public.games g where g.source_session_id = 'ao-vivo-a' and g.owner_user_id = '00000000-0000-0000-0000-000000000011';
$$;
create temporary table final as select public.create_game_normalized_idempotent(pg_temp.partida('[]'), 'ao-vivo-a') as id;
select test.assert(pg_temp.placar() = 't1=10/10 t2=5/5,2,t1', 'finalizacao grava placar e eventos');
select test.assert((select join_token = '61000000-0000-0000-0000-000000000001' from public.games where id = (select id from final)), 'servidor ainda copia o token do convite para o historico');
select test.assert((select profile_id = '00000000-0000-0000-0000-000000000012' from public.game_participants where game_id = (select id from final) and client_id = 'p1'), 'claim ao vivo chega ao historico');
select test.assert(public.create_game_normalized_idempotent(pg_temp.partida('[]'), 'ao-vivo-a') = (select id from final) and pg_temp.placar() = 't1=10/10 t2=5/5,2,t1', 'retry identico do frontend antigo nao muda nada');

-- Duas mimicas "everyone" no mesmo instante, uma anulada, e credito sem pessoa.
create temporary table extra as select '[
  {"type":"mimica","mode":"everyone","turn":3,"round":2,"actor_client":"p2","voided":false,"occurred_at":"2026-01-01T20:10:00Z","recipients":[{"team_client":"t1","points":3}]},
  {"type":"mimica","mode":"everyone","turn":3,"round":2,"actor_client":"p2","voided":false,"occurred_at":"2026-01-01T20:10:00Z","recipients":[{"team_client":"t2","participant_client":"p2","points":9}]},
  {"type":"mimica","mode":"void","turn":4,"round":2,"actor_client":"p1","voided":true,"occurred_at":"2026-01-01T20:11:00Z","recipients":[]}
]'::jsonb as eventos;
select test.assert(public.create_game_normalized_idempotent(pg_temp.partida((select eventos from extra)), 'ao-vivo-a') = (select id from final), 'reenvio devolve a mesma partida');
select test.assert(pg_temp.placar() = 't1=13/13 t2=14/14,5,t2', 'mimicas novas entram e o vencedor acompanha');
select test.assert((select ended_at = '2026-01-01T20:11:00Z' from public.games where id = (select id from final)), 'fim da partida acompanha a ultima mimica');
select public.create_game_normalized_idempotent(pg_temp.partida((select eventos from extra)), 'ao-vivo-a') = (select id from final);
select test.assert(pg_temp.placar() = 't1=13/13 t2=14/14,5,t2', 'reenvio repetido nao duplica');
select public.create_game_normalized_idempotent(pg_temp.partida('[]'), 'ao-vivo-a') = (select id from final);
select test.assert(pg_temp.placar() = 't1=13/13 t2=14/14,5,t2', 'aba atrasada nao remove mimicas');
-- Mesmo id depois de reset (cartas em outro horario), time novo e payload sem eventos.
select public.create_game_normalized_idempotent(pg_temp.partida((select eventos || '{"type":"mimica","mode":"steal","occurred_at":"2026-01-02T20:00:00Z","recipients":[{"team_client":"t1","points":50}]}'::jsonb from extra), '2026-01-02T19:00:00Z'), 'ao-vivo-a') = (select id from final);
select public.create_game_normalized_idempotent(pg_temp.partida((select eventos || '{"type":"mimica","mode":"steal","occurred_at":"2026-01-01T21:00:00Z","recipients":[{"team_client":"t9","points":50}]}'::jsonb from extra)), 'ao-vivo-a') = (select id from final);
select public.create_game_normalized_idempotent('{}', 'ao-vivo-a') = (select id from final);
select test.assert(pg_temp.placar() = 't1=13/13 t2=14/14,5,t2', 'partida reiniciada, time desconhecido e envio vazio nao alteram o historico');

-- "Desfazer" uma mimica ja salva e jogar outra: o envio diverge do historico.
select public.create_game_normalized_idempotent(jsonb_set(pg_temp.partida(eventos || '{"type":"mimica","mode":"steal","occurred_at":"2026-01-01T21:00:00Z","recipients":[{"team_client":"t1","points":50}]}'::jsonb), '{events}', (pg_temp.partida(eventos || '{"type":"mimica","mode":"steal","occurred_at":"2026-01-01T21:00:00Z","recipients":[{"team_client":"t1","points":50}]}'::jsonb)->'events') - 1), 'ao-vivo-a') = (select id from final) from extra;
select test.assert(pg_temp.placar() = 't1=13/13 t2=14/14,5,t2', 'jogada desfeita nao deixa o historico com as duas versoes');

-- Outra conta com o mesmo id de sessao cria a propria partida, sem tocar nesta.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000012","email":"player-b@example.test"}';
select test.assert(public.create_game_normalized_idempotent(pg_temp.partida((select eventos || eventos from extra)), 'ao-vivo-a') <> (select id from final), 'participante nao acrescenta na partida do host');
select test.assert(pg_temp.placar() = 't1=13/13 t2=14/14,5,t2', 'historico do host permanece igual');
select test.expect_error($q$select private.append_postgame_mimica('11000000-0000-0000-0000-000000000001', '{}')$q$, 'permission denied');
reset role;

-- 4. Exclusao do host e, depois, so da sessao.
delete from auth.users where id = '00000000-0000-0000-0000-000000000015';
select test.assert((select count(*) = 0 from public.games where owner_user_id = '00000000-0000-0000-0000-000000000015')
  and (select count(*) = 0 from public.participant_claims where id::text like '81000000%'), 'conta do host e excluida com seus dados');
select test.assert((select count(*) = 1 from public.profiles where id = '00000000-0000-0000-0000-000000000012'), 'contas dos participantes permanecem');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000011","email":"host-a@example.test"}';
delete from public.online_sessions where user_id = auth.uid();
select test.assert((select count(*) = 1 from public.participant_claims where game_id = (select id from final) and online_session_id is null and status = 'active'), 'excluir a sessao preserva o claim ja copiado para o historico');
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-000000000011';
select test.assert((select count(*) = 0 from public.games where owner_user_id = '00000000-0000-0000-0000-000000000011'), 'host com partida e vencedor tambem pode ser excluido');
select 'History access hardening checks passed' as result;
