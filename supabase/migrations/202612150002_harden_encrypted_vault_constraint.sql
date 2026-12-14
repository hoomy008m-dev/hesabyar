-- Harden encrypted vault validation against SQL CHECK's NULL-pass behavior.
-- Missing JSON properties make comparisons NULL; CHECK accepts NULL unless the
-- full predicate is explicitly required to be TRUE.
alter table public.encrypted_vaults
  drop constraint if exists encrypted_vault_envelope_format;

alter table public.encrypted_vaults
  add constraint encrypted_vault_envelope_format check (
    (
      envelope->>'format' = 'hesabyar-vault'
      and envelope->>'version' = '1'
      and jsonb_typeof(envelope) = 'object'
      and jsonb_object_length(envelope) = 8
      and jsonb_typeof(envelope->'iterations') = 'number'
      and (envelope->>'iterations')::numeric between 200000 and 1000000
      and trunc((envelope->>'iterations')::numeric) = (envelope->>'iterations')::numeric
      and envelope->>'algorithm' = 'AES-256-GCM'
      and envelope->>'kdf' = 'PBKDF2-SHA-256'
      and jsonb_typeof(envelope->'ciphertext') = 'string'
      and jsonb_typeof(envelope->'salt') = 'string'
      and jsonb_typeof(envelope->'iv') = 'string'
      and length(envelope->>'salt') = 24
    and envelope->>'salt' ~ '^[A-Za-z0-9+/]{22}==      and length(envelope->>'iv') = 16
    and envelope->>'iv' ~ '^[A-Za-z0-9+/]{16}      and length(envelope->>'ciphertext') between 24 and 69905068
    and mod(length(envelope->>'ciphertext'),4) = 0
    and envelope->>'ciphertext' ~ '^[A-Za-z0-9+/]+={0,2}
    ) is true
  );

      and length(envelope->>'iv') between 16 and 20
      and length(envelope->>'ciphertext') between 24 and 69905068
    ) is true
  );

      and length(envelope->>'ciphertext') between 24 and 69905068
    ) is true
  );

      and length(envelope->>'iv') between 16 and 20
      and length(envelope->>'ciphertext') between 24 and 69905068
    ) is true
  );

    ) is true
  );

      and length(envelope->>'iv') between 16 and 20
      and length(envelope->>'ciphertext') between 24 and 69905068
    ) is true
  );

      and length(envelope->>'ciphertext') between 24 and 69905068
    ) is true
  );

      and length(envelope->>'iv') between 16 and 20
      and length(envelope->>'ciphertext') between 24 and 69905068
    ) is true
  );
