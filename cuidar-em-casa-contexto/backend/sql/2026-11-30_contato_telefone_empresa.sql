-- Migracao: contato_telefone_empresa (30/11/2026). Cadastro da empresa: o "Contato" (nome e telefone num campo so) vira
-- duas caixas, "Nome do contato" (companies.contato, que ja existe) e "Telefone do contato" (companies.contato_tel, nova).
--
-- O que faz:
--   1) cria companies.contato_tel (texto, nunca nulo, padrao vazio, ate 60 caracteres, como os outros telefones);
--   2) nos contatos que ja existem e TERMINAM em telefone com DDD (10 ou 11 digitos, com ou sem +55), separa o telefone,
--      grava formatado, e deixa so o nome em contato. Quem nao termina em telefone com DDD fica INTEIRO em contato.
--      Nenhum caractere de nome e perdido; so some o separador entre o nome e o numero (virgula, hifen, dois-pontos, espaco).
--
-- Efeito em quem nao usa: nenhum. O app antigo nao conhece a coluna e continua funcionando (o padrao e vazio);
-- por isso aplique esta migracao SEMPRE antes de publicar o app novo (o app novo pede a coluna e nao abre os dados sem ela).
-- Idempotente: so mexe em linhas com contato_tel vazio. Desfazer: alter table public.companies drop column contato_tel;
--   (o nome continua em contato, mas o telefone separado se perde; para desfazer sem perda, junte antes:
--    update public.companies set contato = btrim(contato || ' ' || contato_tel), contato_tel = '' where contato_tel <> '';)
-- Ensaio local (Docker): fonte-e-ferramentas/testes/ensaio-contato-empresa.sh

alter table public.companies add column if not exists contato_tel text not null default '' check (char_length(contato_tel) <= 60);

with achado as (
  select id, contato,
         substring(contato from '((?:\+?55[\s-]*)?\(?\d{2}\)?[\s.-]*9?\d{4}[\s.-]*\d{4})\s*$') as numero
    from public.companies
   where contato_tel = '' and contato <> ''
), limpo as (
  select id, contato, numero,
         regexp_replace(numero, '\D', '', 'g') as d
    from achado
   where numero is not null
), pronto as (
  select id, contato, numero,
         case when length(d) > 11 and left(d, 2) = '55' then substr(d, 3) else d end as dd
    from limpo
)
update public.companies c
   set contato_tel = case length(p.dd)
                       when 11 then '(' || substr(p.dd, 1, 2) || ') ' || substr(p.dd, 3, 5) || '-' || substr(p.dd, 8)
                       else         '(' || substr(p.dd, 1, 2) || ') ' || substr(p.dd, 3, 4) || '-' || substr(p.dd, 7)
                     end,
       contato = btrim(regexp_replace(regexp_replace(p.contato, '\s*' || '(\+?55[\s-]*)?' || '\(?\d{2}\)?[\s.-]*9?\d{4}[\s.-]*\d{4}\s*$', ''), '[\s,;:–-]+$', ''))
  from pronto p
 where c.id = p.id and length(p.dd) in (10, 11);

-- Conferencia (deve dar: 0 | 0):
-- select count(*) filter (where contato_tel <> '' and contato_tel !~ '^\(\d{2}\) \d{4,5}-\d{4}$'),
--        count(*) filter (where length(contato) > 300 or length(contato_tel) > 60) from public.companies;
