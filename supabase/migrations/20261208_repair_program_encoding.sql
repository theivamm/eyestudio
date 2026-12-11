begin;

-- Repair persisted seed data without replacing IDs or customized descriptions.
update public.programs
set name = replace(replace(replace(name,
  'C?PSULAS ?LVARO', 'CÁPSULAS ÁLVARO'),
  'TARANT?POLIS', 'TARANTÓPOLIS'),
  'Econom?a P/Arg', 'Economía P/Arg'),
    description = replace(replace(replace(description,
  'C?psulas de ?lvaro', 'Cápsulas de Álvaro'),
  'TARANT?POLIS', 'TARANTÓPOLIS'),
  'Econom?a', 'Economía')
where name in ('C?PSULAS ?LVARO', 'TARANT?POLIS', 'Econom?a P/Arg')
   or description like '%C?psulas de ?lvaro%'
   or description like '%TARANT?POLIS%'
   or description like '%Econom?a%';

commit;
