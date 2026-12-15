-- A 50 MiB plaintext vault gains a 16-byte authentication tag with AES-GCM.
-- The base64 value therefore needs room for 50 MiB + 16 ciphertext bytes.
alter table public.encrypted_vaults
  drop constraint if exists encrypted_vault_envelope_format;

alter table public.encrypted_vaults
  add constraint encrypted_vault_envelope_format check (
    (
      jsonb_typeof(envelope) = 'object'
      and case when jsonb_typeof(envelope) = 'object' then jsonb_object_length(envelope) = 8 else false end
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
