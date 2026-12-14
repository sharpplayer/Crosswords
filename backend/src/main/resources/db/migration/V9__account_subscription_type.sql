ALTER TABLE accounts
    ADD COLUMN subscription_type VARCHAR(20) NOT NULL DEFAULT 'standard'
    CONSTRAINT accounts_subscription_type_check CHECK (subscription_type IN ('standard', 'advanced'));
