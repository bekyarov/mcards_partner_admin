CREATE UNIQUE INDEX "platform_memberships_non_ended_unique"
ON "app"."platform_memberships" USING btree ("user_id")
WHERE "status" <> 'ended';
