import { Module } from '@nestjs/common';
import { EmailModule } from './email';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ChatwootModule } from './chatwoot/chatwoot.module';
import { FirebaseModule } from './firebase/firebase.module';
import { TenantsModule } from './tenants/tenants.module';
import { OrchestratorModule } from './orchestrator';
import { CrmModule } from './crm';
import { TranslationModule } from './translation/translation.module';
import { DataSourcesModule } from './data-sources';
import { BillingModule } from './billing/billing.module';
import { NocoBaseModule } from './nocobase/nocobase.module';
import { FreelancerModule } from './freelancer/freelancer.module';
import { AgentModule } from './agents';
import { DashboardModule } from './dashboard/dashboard.module';
import { TeamModule } from './team/team.module';
import { BrandingModule } from './branding/branding.module';
import { ChannelsModule } from './channels/channels.module';
import { MongodbModule } from './database/mongodb.module';
// ── Etsy Seller Modules ──────────────────────────────────────────
import { EtsyOrdersModule } from './etsy-orders/etsy-orders.module';
import { EtsyListingsModule } from './etsy-listings/etsy-listings.module';
import { EtsyReviewsModule } from './etsy-reviews/etsy-reviews.module';
import { EtsyInventoryModule } from './etsy-inventory/etsy-inventory.module';
import { EtsyMarketingModule } from './etsy-marketing/etsy-marketing.module';

@Module({
  imports: [
    MongodbModule,
    EmailModule,
    ScheduleModule.forRoot(),
    NocoBaseModule,
    FirebaseModule,
    TenantsModule,
    TranslationModule,
    ChatwootModule,
    OrchestratorModule,
    CrmModule,
    DataSourcesModule,
    BillingModule,
    FreelancerModule,
    AgentModule,
    DashboardModule,
    TeamModule,
    BrandingModule,
    ChannelsModule,
    // ── Etsy ────────────────
    EtsyOrdersModule,
    EtsyListingsModule,
    EtsyReviewsModule,
    EtsyInventoryModule,
    EtsyMarketingModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }
