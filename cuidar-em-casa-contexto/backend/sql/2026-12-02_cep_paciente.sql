-- Migracao: cep_paciente (02/12/2026). Cadastro do paciente: o CEP passa a ser guardado (antes era so um auxilio para
-- preencher rua e bairro). Coluna nova patients.cep.
--
-- O que faz: cria patients.cep (texto, nunca nulo, padrao vazio) que so aceita vazio ou o formato 00000-000.
-- Quem ja esta cadastrado fica com CEP vazio.
--
-- Efeito em quem nao usa: nenhum. O app antigo nao conhece a coluna e continua funcionando (o padrao e vazio);
-- por isso aplique esta migracao SEMPRE antes de publicar o app novo (o app novo pede a coluna e nao abre os dados sem ela).
-- Idempotente. Desfazer: alter table public.patients drop column cep;  (o CEP digitado se perde; rua e bairro ficam)
-- Ensaio local (Docker): fonte-e-ferramentas/testes/ensaio-cep-paciente.sh

alter table public.patients add column if not exists cep text not null default '' check (cep = '' or cep ~ '^[0-9]{5}-[0-9]{3}$');

-- Conferencia (deve dar: text|NO|''::text):
-- select data_type||'|'||is_nullable||'|'||column_default from information_schema.columns where table_schema='public' and table_name='patients' and column_name='cep';
