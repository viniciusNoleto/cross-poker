CREATE TABLE "app_errors" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" varchar(20) NOT NULL,
	"route" varchar(160),
	"method" varchar(10),
	"message" text NOT NULL,
	"digest" varchar(64),
	"stack" text,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "request_metrics" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"method" varchar(10) NOT NULL,
	"route" varchar(160) NOT NULL,
	"status" integer NOT NULL,
	"duration_ms" real NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "runtime_metrics" (
	"id" serial PRIMARY KEY NOT NULL,
	"instance" varchar(64) NOT NULL,
	"event_loop_lag_mean_ms" real NOT NULL,
	"event_loop_lag_p99_ms" real NOT NULL,
	"sse_connections" integer NOT NULL,
	"db_pool_total" integer NOT NULL,
	"db_pool_idle" integer NOT NULL,
	"db_pool_waiting" integer NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE INDEX "app_errors_created_at_idx" ON "app_errors" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "request_metrics_created_at_idx" ON "request_metrics" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "runtime_metrics_created_at_idx" ON "runtime_metrics" USING btree ("created_at");