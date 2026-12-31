-- Strictly validate the exact encrypted vault envelope shape.
-- Every predicate is forced to TRUE so missing fields cannot pass CHECK as NULL.
-- PostgreSQL has no built-in key-count function for jsonb; count top-level keys with this immutable helper instead.
create or replace function public.jsonb_key_count(value jsonb)
returns integer
language sql
immutable
strict
set search_path = ''
as $$ select count(*)::integer from pg_catalog.jsonb_object_keys(value) $$;

alter table public.encrypted_vaults
  drop constraint if exists encrypted_vault_envelope_format;

alter table public.encrypted_vaults
  add constraint encrypted_vault_envelope_format check (
    (
      jsonb_typeof(envelope) = 'object'
      and case when jsonb_typeof(envelope) = 'object' then public.jsonb_key_count(envelope) = 8 else false end
      and envelope->>'format' = 'hesabyar-vault'
      and envelope->>'version' = '1'
      and envelope->>'algorithm' = 'AES-256-GCM'
      and envelope->>'kdf' = 'PBKDF2-SHA-256'
      and jsonb_typeof(envelope->'iterations') = 'number'
      and case
        when jsonb_typeof(envelope->'iterations') = 'number'
        then (envelope->>'iterations')::numeric between 200000 and 1000000
          and trunc((envelope->>'iterations')::numeric) = (envelope->>'iterations')::numeric
        else false
      end
      and jsonb_typeof(envelope->'salt') = 'string'
      and length(envelope->>'salt') = 24
      and envelope->>'salt' ~ '^[A-Za-z0-9+/]{22}==$'
      and jsonb_typeof(envelope->'iv') = 'string'
      and length(envelope->>'iv') = 16
      and envelope->>'iv' ~ '^[A-Za-z0-9+/]{16}$'
      and jsonb_typeof(envelope->'ciphertext') = 'string'
      and length(envelope->>'ciphertext') between 24 and 69905088
      and mod(length(envelope->>'ciphertext'),4) = 0
      and envelope->>'ciphertext' ~ '^[A-Za-z0-9+/]+={0,2}$'
    ) is true
  );
