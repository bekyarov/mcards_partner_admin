ALTER TABLE "app"."feature_catalog"
ADD COLUMN "description" text;
--> statement-breakpoint
ALTER TABLE "app"."feature_catalog"
ADD COLUMN "surface" varchar(32) DEFAULT 'configuration' NOT NULL;
--> statement-breakpoint
ALTER TABLE "app"."feature_catalog"
ADD COLUMN "required" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "app"."feature_catalog"
ADD COLUMN "presentation" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "app"."feature_catalog"
ADD CONSTRAINT "feature_catalog_surface_check"
CHECK (
  "surface" IN ('configuration', 'operational_module', 'cardholder_app')
);
--> statement-breakpoint
UPDATE "app"."feature_catalog"
SET "surface" = CASE
  WHEN "key" LIKE 'app.%' THEN 'cardholder_app'
  WHEN "key" LIKE 'module.%' THEN 'operational_module'
  ELSE 'configuration'
END;
--> statement-breakpoint
DROP INDEX "app"."feature_catalog_category_idx";
--> statement-breakpoint
CREATE INDEX "feature_catalog_category_idx"
ON "app"."feature_catalog" USING btree ("surface", "category", "availability");
--> statement-breakpoint
INSERT INTO "app"."feature_catalog" (
  "key",
  "name",
  "description",
  "category",
  "surface",
  "required",
  "presentation",
  "availability",
  "configuration_schema_version"
)
VALUES
  (
    'configuration.brand',
    'Brand configuration',
    'Logos, colors, typography, and core brand identity.',
    'Configuration',
    'configuration',
    false,
    '{"iconKey":"palette"}'::jsonb,
    'available',
    1
  ),
  (
    'configuration.card_product',
    'Card product configuration',
    'Card-product presentation and issuance defaults.',
    'Configuration',
    'configuration',
    false,
    '{"iconKey":"credit-card"}'::jsonb,
    'available',
    1
  ),
  (
    'configuration.app_composition',
    'App composition',
    'Cardholder app availability, preinstallation, and ordering.',
    'Configuration',
    'configuration',
    false,
    '{"iconKey":"layout-grid"}'::jsonb,
    'available',
    2
  ),
  (
    'configuration.benefit_program',
    'Benefit program',
    'Benefit-program name, summary, and terms.',
    'Configuration',
    'configuration',
    false,
    '{"iconKey":"gift"}'::jsonb,
    'available',
    1
  ),
  (
    'configuration.currency_display',
    'Currency display',
    'Currency and amount-formatting presentation.',
    'Configuration',
    'configuration',
    false,
    '{"iconKey":"badge-dollar-sign"}'::jsonb,
    'available',
    1
  ),
  (
    'configuration.operational_settings',
    'Operational settings',
    'Timezone, contact, and operational defaults.',
    'Configuration',
    'configuration',
    false,
    '{"iconKey":"settings"}'::jsonb,
    'available',
    1
  ),
  (
    'module.campaigns',
    'Campaigns',
    'Create timed reward campaigns for segments and launch windows.',
    'Growth',
    'operational_module',
    false,
    '{"iconKey":"megaphone","fallbackColor":"#2563eb"}'::jsonb,
    'available',
    1
  ),
  (
    'module.messages',
    'Messages',
    'Send updates, announcements, and campaign reminders.',
    'Engagement',
    'operational_module',
    false,
    '{"iconKey":"message-square","fallbackColor":"#7c3aed"}'::jsonb,
    'available',
    1
  ),
  (
    'module.round_up',
    'Round-up',
    'Let cardholders round up eligible purchases toward causes or goals.',
    'Money movement',
    'operational_module',
    false,
    '{"iconKey":"circle-dollar-sign","fallbackColor":"#ea580c"}'::jsonb,
    'available',
    1
  ),
  (
    'module.reports',
    'Reports',
    'Review program performance, transactions, and engagement.',
    'Analytics',
    'operational_module',
    false,
    '{"iconKey":"chart-no-axes-combined","fallbackColor":"#059669"}'::jsonb,
    'available',
    1
  ),
  (
    'app.home',
    'Home',
    'The distributor-branded hub that anchors the cardholder experience.',
    'Core',
    'cardholder_app',
    true,
    '{"iconKey":"home","fallbackColor":"#111111"}'::jsonb,
    'available',
    1
  ),
  (
    'app.giving',
    'Giving',
    'Campaign giving, donation flows, and fund designations.',
    'Money movement',
    'cardholder_app',
    false,
    '{"iconKey":"circle-dollar-sign","fallbackColor":"#ff6a1a"}'::jsonb,
    'available',
    1
  ),
  (
    'app.rewards',
    'Rewards',
    'Rewards balance, redemptions, and cardholder incentives.',
    'Engagement',
    'cardholder_app',
    false,
    '{"iconKey":"gift","fallbackColor":"#171717"}'::jsonb,
    'available',
    1
  ),
  (
    'app.partners',
    'Partners',
    'Partner directory, local offers, and marketplace discovery.',
    'Commerce',
    'cardholder_app',
    false,
    '{"iconKey":"store","fallbackColor":"#4f2ea3"}'::jsonb,
    'available',
    1
  ),
  (
    'app.discounts',
    'Discounts',
    'Cardholder discounts, coupons, and limited-time savings.',
    'Commerce',
    'cardholder_app',
    false,
    '{"iconKey":"tag","fallbackColor":"#24c7a1"}'::jsonb,
    'available',
    1
  ),
  (
    'app.updates',
    'Updates',
    'News, announcements, and the app notification center.',
    'Messaging',
    'cardholder_app',
    false,
    '{"iconKey":"bell","fallbackColor":"#34369a"}'::jsonb,
    'available',
    1
  ),
  (
    'app.wallet',
    'Wallet',
    'Apple and Google Wallet access for issued cards.',
    'Cardholder app',
    'cardholder_app',
    false,
    '{"iconKey":"wallet-cards","fallbackColor":"#0f766e"}'::jsonb,
    'available',
    1
  ),
  (
    'app.qr_checkout',
    'QR Pay',
    'QR-code payment and checkout surfaces.',
    'Transactions',
    'cardholder_app',
    false,
    '{"iconKey":"grid-3x3","fallbackColor":"#2563eb"}'::jsonb,
    'available',
    1
  ),
  (
    'app.boosts',
    'Boosts',
    'Timed campaigns and targeted cardholder activation.',
    'Growth',
    'cardholder_app',
    false,
    '{"iconKey":"send","fallbackColor":"#db2777"}'::jsonb,
    'available',
    1
  )
ON CONFLICT ("key") DO UPDATE
SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description",
  "category" = EXCLUDED."category",
  "surface" = EXCLUDED."surface",
  "required" = EXCLUDED."required",
  "presentation" = EXCLUDED."presentation",
  "availability" = EXCLUDED."availability",
  "configuration_schema_version" = EXCLUDED."configuration_schema_version",
  "archived_at" = NULL,
  "updated_at" = now();
