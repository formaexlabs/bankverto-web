# Potential declaration conflicts by selector family

These are repeated exact selectors with differing values. Media variants can be intentional; this inventory is not by itself permission to delete a declaration. The separate deleted-rules record identifies the eight source-proven later winners. Computed-style comparisons are still pending.

## .btn

### `.btn:active:not(:disabled)` — transform

| Value | Location | Conditions |
| --- | --- | --- |
| `scale(.96)` | `app/globals.css:94` | all widths |
| `none` | `app/globals.css:223` | @media (prefers-reduced-motion:reduce) |
| `scale(.96)` | `app/styles/typography-motion.css:25` | all widths |
| `none` | `app/styles/typography-motion.css:74` | @media (prefers-reduced-motion:reduce) |

### `.btn.small` — min-height

| Value | Location | Conditions |
| --- | --- | --- |
| `40px` | `app/globals.css:100` | all widths |
| `44px` | `app/globals.css:212` | @media (max-width:660px) |

### `.status .btn` — margin

| Value | Location | Conditions |
| --- | --- | --- |
| `8px 0 0 10px` | `app/globals.css:204` | all widths |
| `12px 0 0` | `app/globals.css:212` | @media (max-width:660px) |

### `.marketing-actions .btn` — padding-inline

| Value | Location | Conditions |
| --- | --- | --- |
| `10px` | `app/styles/responsive-660.css:4` | @media (max-width:660px) |
| `9px` | `app/styles/mobile-hardening.css:115` | @media (max-width:430px) |

### `:is(.has-persistent-nav,.support-page) .btn:active:not(:disabled)` — transform

| Value | Location | Conditions |
| --- | --- | --- |
| `scale(.96)` | `app/styles/system/components.css:125` | all widths |
| `none` | `app/styles/system/responsive.css:171` | @media (prefers-reduced-motion:reduce) |

### `:is(.has-persistent-nav,.support-page) .accounts-page .account-add-layout .form-stack>.btn` — justify-self

| Value | Location | Conditions |
| --- | --- | --- |
| `end` | `app/styles/system/workflows.css:285` | all widths |
| `stretch` | `app/styles/system/workflows.css:289` | @media (max-width:660px) |

## .card

### `.card` — border-radius

| Value | Location | Conditions |
| --- | --- | --- |
| `var(--radius-card)` | `app/globals.css:152` | all widths |
| `15px 4px 15px 15px` | `app/styles/responsive-660.css:6` | @media (max-width:660px) |

### `.card` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `26px` | `app/globals.css:152` | all widths |
| `20px` | `app/globals.css:212` | @media (max-width:660px) |
| `20px` | `app/styles/responsive-660.css:6` | @media (max-width:660px) |
| `17px` | `app/styles/route-refinements.css:120` | @media (max-width:660px) |

### `.account-panel>.card` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `26px 28px` | `app/styles/product-core-3.css:6` | all widths |
| `20px` | `app/styles/responsive-660.css:13` | @media (max-width:660px) |

### `.legal-page>article.card` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `clamp(28px,5vw,62px)` | `app/styles/product-core-3.css:6` | all widths |
| `22px` | `app/styles/responsive-660.css:13` | @media (max-width:660px) |

### `.ca-page .card` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `20px` | `app/styles/typography-motion.css:99` | @media (max-width:660px) |
| `26px` | `app/styles/ca-workspace-layout.css:9` | all widths |
| `20px` | `app/styles/ca-workspace-layout.css:44` | @media (max-width:660px) |

### `.has-persistent-nav .card` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `28px` | `app/styles/workspace-design.css:31` | all widths |
| `20px` | `app/styles/workspace-design.css:107` | @media (max-width:660px) |

### `:is(.has-persistent-nav,.support-page) .summary-strip>.card` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `20px 24px` | `app/styles/system/components.css:190` | all widths |
| `16px 0` | `app/styles/system/components.css:218` | @media (max-width:660px) |

### `:is(.has-persistent-nav,.support-page) .summary-strip>.card` — border-inline-start

| Value | Location | Conditions |
| --- | --- | --- |
| `1px solid var(--line-soft)` | `app/styles/system/components.css:191` | all widths |
| `0` | `app/styles/system/components.css:218` | @media (max-width:660px) |

### `:is(.has-persistent-nav,.support-page) .card,:is(.has-persistent-nav,.support-page) :is(.analytics-flow,.ranking-panel,.ledger-shell,.practice-attention)` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `var(--panel-padding)` | `app/styles/system/workflows.css:9` | all widths |
| `20px` | `app/styles/system/responsive.css:63` | @media (max-width:660px) |

### `:is(.has-persistent-nav,.support-page) .billing-summary .card` — min-height

| Value | Location | Conditions |
| --- | --- | --- |
| `170px` | `app/styles/system/workflows.css:245` | all widths |
| `0` | `app/styles/system/responsive.css:82` | @media (max-width:660px) |

### `.legal-page>article.card.legal-card` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `48px` | `app/styles/system/public.css:348` | all widths |
| `36px` | `app/styles/system/public.css:398` | @media (max-width:1023px) |
| `28px 24px` | `app/styles/system/public.css:411` | @media (max-width:660px) |
| `24px 20px` | `app/styles/system/public.css:429` | @media (max-width:360px) |

### `.legal-page>article.card.legal-card` — border-radius

| Value | Location | Conditions |
| --- | --- | --- |
| `18px` | `app/styles/system/public.css:348` | all widths |
| `14px` | `app/styles/system/public.css:411` | @media (max-width:660px) |

## .auth-

### `.auth-shell` — width

| Value | Location | Conditions |
| --- | --- | --- |
| `min(1260px,calc(100% - 32px))` | `app/styles/marketing-auth.css:19` | all widths |
| `calc(100% - 12px)` | `app/styles/responsive-660.css:5` | @media (max-width:660px) |
| `min(var(--max),calc(100% - 2 * var(--page-gutter)))` | `app/styles/system/public.css:99` | all widths |

### `.auth-shell` — min-height

| Value | Location | Conditions |
| --- | --- | --- |
| `calc(100dvh - 32px)` | `app/styles/marketing-auth.css:19` | all widths |
| `min(820px,calc(100dvh - 40px))` | `app/styles/system/public.css:99` | all widths |
| `auto` | `app/styles/system/responsive.css:105` | @media (max-width:660px) |

### `.auth-shell` — margin

| Value | Location | Conditions |
| --- | --- | --- |
| `16px auto` | `app/styles/marketing-auth.css:19` | all widths |
| `6px auto` | `app/styles/responsive-660.css:5` | @media (max-width:660px) |
| `20px auto` | `app/styles/system/public.css:99` | all widths |
| `12px auto` | `app/styles/system/responsive.css:105` | @media (max-width:660px) |

### `.auth-shell` — grid-template-columns

| Value | Location | Conditions |
| --- | --- | --- |
| `1.02fr .98fr` | `app/styles/marketing-auth.css:19` | all widths |
| `1fr` | `app/styles/responsive-920.css:7` | @media (max-width:920px) |
| `repeat(2,minmax(0,1fr))` | `app/styles/system/public.css:99` | all widths |
| `minmax(0,1fr)` | `app/styles/system/responsive.css:4` | @media (max-width:920px) |
| `minmax(0,1fr)` | `app/styles/system/responsive.css:105` | @media (max-width:660px) |

### `.auth-shell` — border-radius

| Value | Location | Conditions |
| --- | --- | --- |
| `22px 5px 22px 22px` | `app/styles/marketing-auth.css:19` | all widths |
| `16px 4px 16px 16px` | `app/styles/responsive-660.css:5` | @media (max-width:660px) |
| `24px` | `app/styles/workspace-design.css:279` | all widths |
| `12px` | `app/styles/system/public.css:99` | all widths |
| `16px` | `app/styles/system/public.css:271` | @media (max-width:760px) |
| `12px` | `app/styles/system/responsive.css:105` | @media (max-width:660px) |

### `.auth-aside` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `42px` | `app/styles/marketing-auth.css:20` | all widths |
| `34px` | `app/styles/responsive-920.css:7` | @media (max-width:920px) |
| `24px` | `app/styles/responsive-660.css:5` | @media (max-width:660px) |
| `22px` | `app/styles/route-refinements.css:125` | @media (max-width:660px) |
| `22px` | `app/styles/mobile-hardening.css:87` | @media (max-width:660px) |
| `40px` | `app/styles/system/public.css:101` | all widths |
| `32px` | `app/styles/system/responsive.css:34` | @media (max-width:1023px) |
| `24px` | `app/styles/system/responsive.css:106` | @media (max-width:660px) |
| `24px` | `app/styles/system/responsive.css:176` | @media (max-width:920px) |
| `20px` | `app/styles/system/responsive.css:180` | @media (max-width:660px) |
| `20px` | `app/styles/system/responsive.css:264` | @media (max-width:660px) |

### `.auth-aside` — justify-content

| Value | Location | Conditions |
| --- | --- | --- |
| `space-between` | `app/styles/marketing-auth.css:20` | all widths |
| `center` | `app/styles/system/responsive.css:264` | @media (max-width:660px) |

### `.auth-aside` — background

| Value | Location | Conditions |
| --- | --- | --- |
| `var(--ink)` | `app/styles/marketing-auth.css:20` | all widths |
| `var(--surface)` | `app/styles/workspace-design.css:279` | all widths |
| `var(--surface-2)` | `app/styles/system/public.css:101` | all widths |
| `var(--cream)` | `app/styles/system/public.css:254` | all widths |
| `var(--cream)` | `app/styles/system/public.css:270` | @media (max-width:760px) |

### `.auth-aside` — color

| Value | Location | Conditions |
| --- | --- | --- |
| `#f7f6f2` | `app/styles/marketing-auth.css:20` | all widths |
| `var(--ink)` | `app/styles/workspace-design.css:279` | all widths |
| `var(--ink)` | `app/styles/system/public.css:254` | all widths |

### `.auth-story` — margin

| Value | Location | Conditions |
| --- | --- | --- |
| `auto 0` | `app/styles/marketing-auth.css:20` | all widths |
| `28px 0 0` | `app/styles/route-refinements.css:126` | @media (max-width:660px) |
| `20px 0` | `app/styles/mobile-hardening.css:88` | @media (max-width:660px) |

### `.auth-story h2` — margin

| Value | Location | Conditions |
| --- | --- | --- |
| `20px 0` | `app/styles/marketing-auth.css:20` | all widths |
| `14px 0` | `app/styles/route-refinements.css:127` | @media (max-width:660px) |
| `12px 0` | `app/styles/mobile-hardening.css:89` | @media (max-width:660px) |

### `.auth-story h2` — font-size

| Value | Location | Conditions |
| --- | --- | --- |
| `clamp(50px,6vw,80px)` | `app/styles/marketing-auth.css:20` | all widths |
| `48px` | `app/styles/responsive-660.css:5` | @media (max-width:660px) |
| `clamp(38px,11vw,46px)` | `app/styles/route-refinements.css:127` | @media (max-width:660px) |
| `38px` | `app/styles/mobile-hardening.css:89` | @media (max-width:660px) |
| `48px` | `app/styles/typography-motion.css:53` | @media (max-width:660px) |
| `clamp(42px,5.5vw,72px)` | `app/styles/workspace-design.css:279` | all widths |
| `clamp(42px,5vw,64px)` | `app/styles/system/public.css:24` | all widths |
| `40px` | `app/styles/system/responsive.css:106` | @media (max-width:660px) |

### `.auth-story h2` — font-weight

| Value | Location | Conditions |
| --- | --- | --- |
| `470` | `app/styles/marketing-auth.css:20` | all widths |
| `600` | `app/styles/system/public.css:24` | all widths |

### `.auth-story h2` — letter-spacing

| Value | Location | Conditions |
| --- | --- | --- |
| `-.055em` | `app/styles/marketing-auth.css:20` | all widths |
| `-.04em` | `app/styles/workspace-design.css:279` | all widths |
| `-.02em` | `app/styles/system/public.css:24` | all widths |

### `.auth-story h2` — line-height

| Value | Location | Conditions |
| --- | --- | --- |
| `.95` | `app/styles/marketing-auth.css:20` | all widths |
| `1.08` | `app/styles/workspace-design.css:279` | all widths |
| `1.1` | `app/styles/system/public.css:24` | all widths |

### `.auth-story>p` — color

| Value | Location | Conditions |
| --- | --- | --- |
| `#c8c4ba` | `app/styles/marketing-auth.css:20` | all widths |
| `var(--steel)` | `app/styles/workspace-design.css:279` | all widths |

### `.auth-story>p` — font-size

| Value | Location | Conditions |
| --- | --- | --- |
| `16px` | `app/styles/marketing-auth.css:20` | all widths |
| `14px` | `app/styles/route-refinements.css:128` | @media (max-width:660px) |
| `13px` | `app/styles/mobile-hardening.css:90` | @media (max-width:660px) |

### `.auth-ledger-art` — margin-top

| Value | Location | Conditions |
| --- | --- | --- |
| `48px` | `app/styles/marketing-auth.css:20` | all widths |
| `32px` | `app/styles/system/public.css:257` | all widths |

### `.auth-ledger-art>div` — grid-template-columns

| Value | Location | Conditions |
| --- | --- | --- |
| `120px 1fr` | `app/styles/marketing-auth.css:20` | all widths |
| `90px 1fr` | `app/styles/responsive-660.css:5` | @media (max-width:660px) |
| `40px minmax(0,1fr)` | `app/styles/system/public.css:258` | all widths |

### `.auth-ledger-art>div` — gap

| Value | Location | Conditions |
| --- | --- | --- |
| `18px` | `app/styles/marketing-auth.css:20` | all widths |
| `5px 16px` | `app/styles/system/public.css:258` | all widths |

### `.auth-ledger-art>div` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `17px 0` | `app/styles/marketing-auth.css:20` | all widths |
| `20px` | `app/styles/system/public.css:258` | all widths |

### `.auth-ledger-art span` — color

| Value | Location | Conditions |
| --- | --- | --- |
| `#9f9a91` | `app/styles/marketing-auth.css:20` | all widths |
| `var(--steel)` | `app/styles/system/public.css:260` | all widths |

### `.auth-ledger-art b` — font-size

| Value | Location | Conditions |
| --- | --- | --- |
| `13px` | `app/styles/marketing-auth.css:20` | all widths |
| `14px` | `app/styles/system/public.css:261` | all widths |

### `.auth-form` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `58px clamp(30px,5vw,78px)` | `app/styles/marketing-auth.css:21` | all widths |
| `48px 32px` | `app/styles/responsive-920.css:7` | @media (max-width:920px) |
| `34px 20px` | `app/styles/responsive-660.css:5` | @media (max-width:660px) |
| `28px 18px 34px` | `app/styles/route-refinements.css:130` | @media (max-width:660px) |
| `28px 18px` | `app/styles/mobile-hardening.css:92` | @media (max-width:660px) |
| `48px` | `app/styles/system/public.css:30` | all widths |
| `28px 24px` | `app/styles/system/public.css:272` | @media (max-width:760px) |
| `36px` | `app/styles/system/responsive.css:34` | @media (max-width:1023px) |
| `28px 24px` | `app/styles/system/responsive.css:106` | @media (max-width:660px) |
| `32px` | `app/styles/system/responsive.css:178` | @media (max-width:920px) |
| `28px 20px` | `app/styles/system/responsive.css:180` | @media (max-width:660px) |
| `24px 20px` | `app/styles/system/responsive.css:265` | @media (max-width:660px) |

### `.auth-tabs` — gap

| Value | Location | Conditions |
| --- | --- | --- |
| `24px` | `app/styles/marketing-auth.css:21` | all widths |
| `28px` | `app/styles/system/public.css:117` | all widths |

### `.auth-tabs` — margin-bottom

| Value | Location | Conditions |
| --- | --- | --- |
| `48px` | `app/styles/marketing-auth.css:21` | all widths |
| `32px` | `app/styles/responsive-660.css:5` | @media (max-width:660px) |
| `32px` | `app/styles/system/public.css:117` | all widths |

### `.auth-tabs a` — font-size

| Value | Location | Conditions |
| --- | --- | --- |
| `12px` | `app/styles/marketing-auth.css:21` | all widths |
| `13px` | `app/styles/workspace-design.css:279` | all widths |
| `13px` | `app/styles/system/public.css:119` | all widths |

### `.auth-card h1` — font-size

| Value | Location | Conditions |
| --- | --- | --- |
| `clamp(32px,4vw,48px)` | `app/styles/marketing-auth.css:21` | all widths |
| `32px` | `app/styles/responsive-660.css:5` | @media (max-width:660px) |
| `30px` | `app/styles/route-refinements.css:131` | @media (max-width:660px) |
| `30px` | `app/styles/mobile-hardening.css:93` | @media (max-width:660px) |
| `30px` | `app/styles/system/public.css:26` | all widths |
| `28px` | `app/styles/system/responsive.css:107` | @media (max-width:660px) |

### `.auth-card h1` — font-weight

| Value | Location | Conditions |
| --- | --- | --- |
| `500` | `app/styles/marketing-auth.css:21` | all widths |
| `650` | `app/styles/workspace-design.css:279` | all widths |
| `600` | `app/styles/system/public.css:26` | all widths |

### `.auth-card h1` — letter-spacing

| Value | Location | Conditions |
| --- | --- | --- |
| `-.045em` | `app/styles/marketing-auth.css:21` | all widths |
| `-.03em` | `app/styles/system/public.css:26` | all widths |

### `.auth-aside` — min-height

| Value | Location | Conditions |
| --- | --- | --- |
| `420px` | `app/styles/responsive-920.css:7` | @media (max-width:920px) |
| `360px` | `app/styles/responsive-660.css:5` | @media (max-width:660px) |
| `auto` | `app/styles/route-refinements.css:125` | @media (max-width:660px) |
| `220px` | `app/styles/mobile-hardening.css:87` | @media (max-width:660px) |
| `0` | `app/styles/system/responsive.css:176` | @media (max-width:920px) |

### `.auth-ledger-art` — display

| Value | Location | Conditions |
| --- | --- | --- |
| `none` | `app/styles/mobile-hardening.css:91` | @media (max-width:660px) |
| `grid` | `app/styles/system/public.css:257` | all widths |

## .identity-ledger

### `.identity-ledger` — min-width

| Value | Location | Conditions |
| --- | --- | --- |
| `1180px` | `app/styles/product-core-2.css:5` | all widths |
| `0` | `app/styles/route-refinements.css:95` | @media (max-width:660px) |
| `0 !important` | `app/styles/mobile-hardening.css:74` | @media (max-width:660px) |

### `.has-persistent-nav .identity-ledger` — min-width

| Value | Location | Conditions |
| --- | --- | --- |
| `1000px` | `app/styles/workspace-design.css:128` | all widths |
| `0` | `app/styles/workspace-design.css:134` | @media (max-width:660px) |

### `.has-persistent-nav .identity-ledger td` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `16px 12px` | `app/styles/workspace-design.css:128` | all widths |
| `10px 0` | `app/styles/workspace-design.css:134` | @media (max-width:660px) |

### `.has-persistent-nav .identity-ledger .merchant-cell .cell-input` — font-size

| Value | Location | Conditions |
| --- | --- | --- |
| `14px` | `app/styles/workspace-design.css:130` | all widths |
| `16px` | `app/styles/workspace-design.css:134` | @media (max-width:660px) |

### `.has-persistent-nav .identity-ledger .merchant-cell .cell-input` — min-height

| Value | Location | Conditions |
| --- | --- | --- |
| `32px` | `app/styles/workspace-design.css:130` | all widths |
| `44px` | `app/styles/workspace-design.css:134` | @media (max-width:660px) |

### `:is(.has-persistent-nav,.support-page) .identity-ledger tr` — gap

| Value | Location | Conditions |
| --- | --- | --- |
| `0 12px` | `app/styles/system/responsive.css:151` | @media (max-width:660px) |
| `12px 16px` | `app/styles/system/responsive.css:353` | @media (max-width:660px) |

### `:is(.has-persistent-nav,.support-page) .identity-ledger tr` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `16px` | `app/styles/system/responsive.css:151` | @media (max-width:660px) |
| `20px` | `app/styles/system/responsive.css:353` | @media (max-width:660px) |

### `:is(.has-persistent-nav,.support-page) .identity-ledger tr` — border-radius

| Value | Location | Conditions |
| --- | --- | --- |
| `10px` | `app/styles/system/responsive.css:151` | @media (max-width:660px) |
| `14px` | `app/styles/system/responsive.css:353` | @media (max-width:660px) |

### `:is(.has-persistent-nav,.support-page) .identity-ledger td` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `12px 0 !important` | `app/styles/system/responsive.css:152` | @media (max-width:660px) |
| `0 !important` | `app/styles/system/responsive.css:354` | @media (max-width:660px) |

### `:is(.has-persistent-nav,.support-page) .identity-ledger .ledger-amount strong` — font-size

| Value | Location | Conditions |
| --- | --- | --- |
| `14px` | `app/styles/system/responsive.css:159` | @media (max-width:660px) |
| `20px` | `app/styles/system/responsive.css:360` | @media (max-width:660px) |

## .mobile-card-table

### `.mobile-card-table thead` — position

| Value | Location | Conditions |
| --- | --- | --- |
| `absolute` | `app/styles/route-refinements.css:81` | @media (max-width:660px) |
| `absolute !important` | `app/styles/mobile-hardening.css:44` | @media (max-width:660px) |

### `.mobile-card-table thead` — width

| Value | Location | Conditions |
| --- | --- | --- |
| `1px` | `app/styles/route-refinements.css:81` | @media (max-width:660px) |
| `1px !important` | `app/styles/mobile-hardening.css:44` | @media (max-width:660px) |

### `.mobile-card-table thead` — height

| Value | Location | Conditions |
| --- | --- | --- |
| `1px` | `app/styles/route-refinements.css:81` | @media (max-width:660px) |
| `1px !important` | `app/styles/mobile-hardening.css:44` | @media (max-width:660px) |

### `.mobile-card-table thead` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `0` | `app/styles/route-refinements.css:81` | @media (max-width:660px) |
| `0 !important` | `app/styles/mobile-hardening.css:44` | @media (max-width:660px) |

### `.mobile-card-table thead` — margin

| Value | Location | Conditions |
| --- | --- | --- |
| `-1px` | `app/styles/route-refinements.css:81` | @media (max-width:660px) |
| `-1px !important` | `app/styles/mobile-hardening.css:44` | @media (max-width:660px) |

### `.mobile-card-table thead` — overflow

| Value | Location | Conditions |
| --- | --- | --- |
| `hidden` | `app/styles/route-refinements.css:81` | @media (max-width:660px) |
| `hidden !important` | `app/styles/mobile-hardening.css:44` | @media (max-width:660px) |

### `.mobile-card-table thead` — clip

| Value | Location | Conditions |
| --- | --- | --- |
| `rect(0,0,0,0)` | `app/styles/route-refinements.css:81` | @media (max-width:660px) |
| `rect(0,0,0,0) !important` | `app/styles/mobile-hardening.css:44` | @media (max-width:660px) |

### `.mobile-card-table thead` — white-space

| Value | Location | Conditions |
| --- | --- | --- |
| `nowrap` | `app/styles/route-refinements.css:81` | @media (max-width:660px) |
| `nowrap !important` | `app/styles/mobile-hardening.css:44` | @media (max-width:660px) |

### `.mobile-card-table thead` — border

| Value | Location | Conditions |
| --- | --- | --- |
| `0` | `app/styles/route-refinements.css:81` | @media (max-width:660px) |
| `0 !important` | `app/styles/mobile-hardening.css:44` | @media (max-width:660px) |

### `.mobile-card-table tr` — display

| Value | Location | Conditions |
| --- | --- | --- |
| `grid` | `app/styles/route-refinements.css:83` | @media (max-width:660px) |
| `block` | `app/styles/mobile-hardening.css:46` | @media (max-width:660px) |

### `.mobile-card-table tr` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `4px 14px` | `app/styles/route-refinements.css:83` | @media (max-width:660px) |
| `6px 12px` | `app/styles/mobile-hardening.css:46` | @media (max-width:660px) |

### `.mobile-card-table tr` — border

| Value | Location | Conditions |
| --- | --- | --- |
| `1px solid var(--line)` | `app/styles/route-refinements.css:83` | @media (max-width:660px) |
| `1px solid var(--line-soft)` | `app/styles/mobile-hardening.css:46` | @media (max-width:660px) |

### `.mobile-card-table tr` — border-radius

| Value | Location | Conditions |
| --- | --- | --- |
| `14px 4px 14px 14px` | `app/styles/route-refinements.css:83` | @media (max-width:660px) |
| `13px` | `app/styles/mobile-hardening.css:46` | @media (max-width:660px) |

### `.mobile-card-table td` — gap

| Value | Location | Conditions |
| --- | --- | --- |
| `12px` | `app/styles/route-refinements.css:84` | @media (max-width:660px) |
| `10px` | `app/styles/mobile-hardening.css:47` | @media (max-width:660px) |

### `.mobile-card-table td` — width

| Value | Location | Conditions |
| --- | --- | --- |
| `auto !important` | `app/styles/route-refinements.css:84` | @media (max-width:660px) |
| `100%` | `app/styles/mobile-hardening.css:47` | @media (max-width:660px) |

### `.mobile-card-table td` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `11px 0 !important` | `app/styles/route-refinements.css:84` | @media (max-width:660px) |
| `10px 0 !important` | `app/styles/mobile-hardening.css:47` | @media (max-width:660px) |

### `.mobile-card-table td::before` — font

| Value | Location | Conditions |
| --- | --- | --- |
| `600 12px/1.35 var(--mono)` | `app/styles/route-refinements.css:86` | @media (max-width:660px) |
| `600 12px/1.45 var(--sans)` | `app/styles/typography-motion.css:101` | @media (max-width:660px) |

### `.mobile-card-table td::before` — letter-spacing

| Value | Location | Conditions |
| --- | --- | --- |
| `.06em` | `app/styles/route-refinements.css:86` | @media (max-width:660px) |
| `0` | `app/styles/typography-motion.css:101` | @media (max-width:660px) |

## .app-nav-

### `.app-nav-panel` — display

| Value | Location | Conditions |
| --- | --- | --- |
| `flex` | `app/globals.css:117` | all widths |
| `none` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `none` | `app/styles/typography-motion.css:42` | @media (max-width:1280px) |

### `.app-nav-panel` — align-items

| Value | Location | Conditions |
| --- | --- | --- |
| `center` | `app/globals.css:117` | all widths |
| `stretch` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `stretch` | `app/styles/typography-motion.css:42` | @media (max-width:1280px) |

### `.app-nav-main` — display

| Value | Location | Conditions |
| --- | --- | --- |
| `flex` | `app/globals.css:118` | all widths |
| `grid` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `grid` | `app/styles/typography-motion.css:44` | @media (max-width:1280px) |

### `.app-nav-main` — gap

| Value | Location | Conditions |
| --- | --- | --- |
| `2px` | `app/globals.css:118` | all widths |
| `3px` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `4px` | `app/styles/typography-motion.css:44` | @media (max-width:1280px) |

### `.app-nav-group` — position

| Value | Location | Conditions |
| --- | --- | --- |
| `relative` | `app/globals.css:122` | all widths |
| `static` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `static` | `app/styles/typography-motion.css:47` | @media (max-width:1280px) |

### `.app-nav-menu` — position

| Value | Location | Conditions |
| --- | --- | --- |
| `absolute` | `app/globals.css:127` | all widths |
| `static` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `static` | `app/styles/typography-motion.css:48` | @media (max-width:1280px) |

### `.app-nav-menu` — transform

| Value | Location | Conditions |
| --- | --- | --- |
| `translateX(-50%)` | `app/globals.css:127` | all widths |
| `none` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `none` | `app/styles/typography-motion.css:48` | @media (max-width:1280px) |

### `.app-nav-menu` — width

| Value | Location | Conditions |
| --- | --- | --- |
| `420px` | `app/globals.css:127` | all widths |
| `100%` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `100%` | `app/styles/typography-motion.css:48` | @media (max-width:1280px) |

### `.app-nav-menu` — grid-template-columns

| Value | Location | Conditions |
| --- | --- | --- |
| `1fr 1fr` | `app/globals.css:127` | all widths |
| `1fr 1fr` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `1fr` | `app/styles/responsive-660.css:3` | @media (max-width:660px) |
| `1fr 1fr` | `app/styles/typography-motion.css:48` | @media (max-width:1280px) |

### `.app-nav-menu` — background

| Value | Location | Conditions |
| --- | --- | --- |
| `var(--paper)` | `app/globals.css:127` | all widths |
| `var(--canvas)` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `var(--canvas)` | `app/styles/typography-motion.css:48` | @media (max-width:1280px) |

### `.app-nav-actions` — display

| Value | Location | Conditions |
| --- | --- | --- |
| `flex` | `app/globals.css:130` | all widths |
| `grid` | `app/styles/responsive-660.css:3` | @media (max-width:660px) |
| `grid` | `app/styles/typography-motion.css:57` | @media (max-width:660px) |

### `.app-nav-main>a:nth-child(4)` — display

| Value | Location | Conditions |
| --- | --- | --- |
| `none` | `app/styles/responsive-1180.css:3` | @media (max-width:1180px) |
| `flex` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `flex` | `app/styles/typography-motion.css:45` | @media (max-width:1280px) |

### `.app-nav-panel` — position

| Value | Location | Conditions |
| --- | --- | --- |
| `absolute` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `fixed` | `app/styles/responsive-660.css:3` | @media (max-width:660px) |
| `absolute` | `app/styles/typography-motion.css:42` | @media (max-width:1280px) |
| `fixed` | `app/styles/typography-motion.css:54` | @media (max-width:660px) |

### `.app-nav-panel` — top

| Value | Location | Conditions |
| --- | --- | --- |
| `calc(100% + 8px)` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `72px` | `app/styles/responsive-660.css:3` | @media (max-width:660px) |
| `calc(72px + env(safe-area-inset-top))` | `app/styles/route-refinements.css:150` | @media (max-width:660px) |
| `calc(100% + 8px)` | `app/styles/typography-motion.css:42` | @media (max-width:1280px) |
| `72px` | `app/styles/typography-motion.css:54` | @media (max-width:660px) |

### `.app-nav-panel` — left

| Value | Location | Conditions |
| --- | --- | --- |
| `0` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `10px` | `app/styles/responsive-660.css:3` | @media (max-width:660px) |
| `max(10px,env(safe-area-inset-left))` | `app/styles/route-refinements.css:150` | @media (max-width:660px) |
| `0` | `app/styles/typography-motion.css:42` | @media (max-width:1280px) |
| `10px` | `app/styles/typography-motion.css:54` | @media (max-width:660px) |

### `.app-nav-panel` — right

| Value | Location | Conditions |
| --- | --- | --- |
| `0` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `10px` | `app/styles/responsive-660.css:3` | @media (max-width:660px) |
| `max(10px,env(safe-area-inset-right))` | `app/styles/route-refinements.css:150` | @media (max-width:660px) |
| `0` | `app/styles/typography-motion.css:42` | @media (max-width:1280px) |
| `10px` | `app/styles/typography-motion.css:54` | @media (max-width:660px) |

### `.app-nav-panel` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `10px` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `10px` | `app/styles/responsive-660.css:3` | @media (max-width:660px) |
| `12px` | `app/styles/typography-motion.css:42` | @media (max-width:1280px) |

### `.menu-open .app-nav-panel` — animation

| Value | Location | Conditions |
| --- | --- | --- |
| `menu-in .16s var(--ease) both` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `surface-arrive .18s var(--ease)` | `app/styles/typography-motion.css:43` | @media (max-width:1280px) |

### `.app-nav-main` — grid-template-columns

| Value | Location | Conditions |
| --- | --- | --- |
| `1fr 1fr` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `1fr` | `app/styles/responsive-660.css:3` | @media (max-width:660px) |
| `1fr 1fr` | `app/styles/typography-motion.css:44` | @media (max-width:1280px) |

### `.app-nav-group` — grid-column

| Value | Location | Conditions |
| --- | --- | --- |
| `1/-1` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `auto` | `app/styles/responsive-660.css:3` | @media (max-width:660px) |
| `1/-1` | `app/styles/typography-motion.css:47` | @media (max-width:1280px) |
| `auto` | `app/styles/typography-motion.css:56` | @media (max-width:660px) |

### `.app-nav-actions` — padding-top

| Value | Location | Conditions |
| --- | --- | --- |
| `8px` | `app/styles/responsive-920.css:5` | @media (max-width:920px) |
| `10px` | `app/styles/typography-motion.css:49` | @media (max-width:1280px) |

### `.app-nav-panel` — max-height

| Value | Location | Conditions |
| --- | --- | --- |
| `calc(100dvh - 84px)` | `app/styles/responsive-660.css:3` | @media (max-width:660px) |
| `calc(100dvh - 84px - env(safe-area-inset-top) - env(safe-area-inset-bottom))` | `app/styles/route-refinements.css:150` | @media (max-width:660px) |
| `calc(100dvh - 84px)` | `app/styles/typography-motion.css:54` | @media (max-width:660px) |

### `.app-nav-actions` — grid-template-columns

| Value | Location | Conditions |
| --- | --- | --- |
| `1fr 1fr` | `app/styles/responsive-660.css:3` | @media (max-width:660px) |
| `1fr !important` | `app/styles/mobile-hardening.css:83` | @media (max-width:660px) |
| `1fr 1fr` | `app/styles/typography-motion.css:57` | @media (max-width:660px) |

### `.workspace-navigation .app-nav-panel` — position

| Value | Location | Conditions |
| --- | --- | --- |
| `static` | `app/styles/workspace-design.css:16` | all widths |
| `absolute` | `app/styles/workspace-design.css:91` | @media (max-width:1023px) |

### `.workspace-navigation .app-nav-panel` — display

| Value | Location | Conditions |
| --- | --- | --- |
| `flex` | `app/styles/workspace-design.css:16` | all widths |
| `none` | `app/styles/workspace-design.css:91` | @media (max-width:1023px) |

### `.workspace-navigation .app-nav-panel` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `0` | `app/styles/workspace-design.css:16` | all widths |
| `20px 24px` | `app/styles/workspace-design.css:91` | @media (max-width:1023px) |
| `20px 16px` | `app/styles/workspace-design.css:103` | @media (max-width:660px) |

### `.workspace-navigation .app-nav-panel` — background

| Value | Location | Conditions |
| --- | --- | --- |
| `transparent` | `app/styles/workspace-design.css:16` | all widths |
| `var(--paper)` | `app/styles/workspace-design.css:91` | @media (max-width:1023px) |
| `var(--cream)` | `app/styles/system/responsive.css:309` | @media (max-width:660px) |

### `.workspace-navigation .app-nav-main` — display

| Value | Location | Conditions |
| --- | --- | --- |
| `flex` | `app/styles/workspace-design.css:18` | all widths |
| `grid` | `app/styles/workspace-design.css:93` | @media (max-width:1023px) |

### `.workspace-navigation .app-nav-section>a,.workspace-navigation .app-nav-link` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `10px 12px` | `app/styles/workspace-design.css:21` | all widths |
| `11px 14px` | `app/styles/system/shell.css:42` | all widths |

### `.workspace-navigation .app-nav-section>a,.workspace-navigation .app-nav-link` — min-height

| Value | Location | Conditions |
| --- | --- | --- |
| `40px` | `app/styles/workspace-design.css:21` | all widths |
| `36px` | `app/styles/workspace-design.css:82` | @media (min-width:1024px) and (max-height:850px) |
| `44px` | `app/styles/workspace-design.css:94` | @media (max-width:1023px) |
| `44px` | `app/styles/system/shell.css:42` | all widths |
| `44px` | `app/styles/system/responsive.css:30` | @media (max-width:1023px) |

### `.workspace-navigation .app-nav-section>a,.workspace-navigation .app-nav-link` — font-size

| Value | Location | Conditions |
| --- | --- | --- |
| `13px` | `app/styles/workspace-design.css:21` | all widths |
| `14px` | `app/styles/workspace-design.css:94` | @media (max-width:1023px) |
| `14px` | `app/styles/system/shell.css:42` | all widths |
| `14px` | `app/styles/system/responsive.css:30` | @media (max-width:1023px) |

### `.workspace-navigation .app-nav-section>a,.workspace-navigation .app-nav-link` — line-height

| Value | Location | Conditions |
| --- | --- | --- |
| `1.4` | `app/styles/workspace-design.css:21` | all widths |
| `1.5` | `app/styles/system/shell.css:42` | all widths |

### `.workspace-navigation .app-nav-section>a,.workspace-navigation .app-nav-link` — transition

| Value | Location | Conditions |
| --- | --- | --- |
| `background-color .15s ease,color .15s ease` | `app/styles/workspace-design.css:21` | all widths |
| `none` | `app/styles/workspace-design.css:112` | @media (prefers-reduced-motion:reduce) |

### `.workspace-navigation .app-nav-section>a.active,.workspace-navigation .app-nav-link.active` — background

| Value | Location | Conditions |
| --- | --- | --- |
| `var(--ink)` | `app/styles/workspace-design.css:24` | all widths |
| `var(--orange-soft)` | `app/styles/system/shell.css:44` | all widths |

### `.workspace-navigation .app-nav-section>a.active,.workspace-navigation .app-nav-link.active` — color

| Value | Location | Conditions |
| --- | --- | --- |
| `var(--paper)` | `app/styles/workspace-design.css:24` | all widths |
| `var(--orange-deep)` | `app/styles/system/shell.css:44` | all widths |

### `.workspace-navigation .app-nav-section>a.active,.workspace-navigation .app-nav-link.active` — font-weight

| Value | Location | Conditions |
| --- | --- | --- |
| `650` | `app/styles/workspace-design.css:24` | all widths |
| `600` | `app/styles/system/shell.css:44` | all widths |

### `.workspace-navigation .app-nav-actions` — grid-template-columns

| Value | Location | Conditions |
| --- | --- | --- |
| `1fr` | `app/styles/workspace-design.css:25` | all widths |
| `repeat(2,minmax(0,1fr))` | `app/styles/workspace-design.css:95` | @media (max-width:1023px) |

### `.workspace-navigation .app-nav-panel` — max-height

| Value | Location | Conditions |
| --- | --- | --- |
| `calc(100dvh - 72px)` | `app/styles/workspace-design.css:91` | @media (max-width:1023px) |
| `calc(100dvh - 68px)` | `app/styles/workspace-design.css:103` | @media (max-width:660px) |
| `calc(100dvh - 78px - env(safe-area-inset-top))` | `app/styles/system/responsive.css:252` | @media (max-width:660px) |

### `.workspace-navigation.menu-open .app-nav-panel` — animation

| Value | Location | Conditions |
| --- | --- | --- |
| `surface-arrive .16s var(--ease) both` | `app/styles/workspace-design.css:92` | @media (max-width:1023px) |
| `none` | `app/styles/workspace-design.css:112` | @media (prefers-reduced-motion:reduce) |

### `.workspace-navigation .app-nav-main` — grid-template-columns

| Value | Location | Conditions |
| --- | --- | --- |
| `repeat(2,minmax(0,1fr))` | `app/styles/workspace-design.css:93` | @media (max-width:1023px) |
| `1fr` | `app/styles/workspace-design.css:103` | @media (max-width:660px) |

## .section-head

### `.topline h1,.page h1,.section-head h1,.account-panel>h1` — font-size

| Value | Location | Conditions |
| --- | --- | --- |
| `clamp(32px,3.5vw,44px)` | `app/globals.css:149` | all widths |
| `42px` | `app/styles/responsive-660.css:6` | @media (max-width:660px) |
| `clamp(30px,8vw,36px)` | `app/styles/typography-motion.css:100` | @media (max-width:660px) |

### `.section-head` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `32px 0 24px` | `app/globals.css:159` | all widths |
| `38px 2px 22px` | `app/styles/responsive-660.css:6` | @media (max-width:660px) |

### `.section-head h2` — font-size

| Value | Location | Conditions |
| --- | --- | --- |
| `clamp(28px,3vw,42px)` | `app/globals.css:161` | all widths |
| `clamp(24px,7.5vw,30px)` | `app/styles/route-refinements.css:118` | @media (max-width:660px) |

### `.ca-page>.section-head,.ca-overview-header` — gap

| Value | Location | Conditions |
| --- | --- | --- |
| `28px` | `app/styles/ca-workspace-layout.css:3` | all widths |
| `20px` | `app/styles/ca-workspace-layout.css:43` | @media (max-width:920px) |

### `.ca-page>.section-head,.ca-overview-header` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `40px 0 28px` | `app/styles/ca-workspace-layout.css:3` | all widths |
| `28px 0 24px` | `app/styles/ca-workspace-layout.css:44` | @media (max-width:660px) |

### `.has-persistent-nav :is(.topline,.ca-overview-header,.ca-page>.section-head,.workspace-upgrade>.section-head)` — padding

| Value | Location | Conditions |
| --- | --- | --- |
| `0 0 28px` | `app/styles/workspace-design.css:28` | all widths |
| `0 0 24px` | `app/styles/workspace-design.css:105` | @media (max-width:660px) |

### `.has-persistent-nav :is(.topline,.ca-overview-header,.ca-page>.section-head,.workspace-upgrade>.section-head)` — gap

| Value | Location | Conditions |
| --- | --- | --- |
| `24px` | `app/styles/workspace-design.css:28` | all widths |
| `16px` | `app/styles/workspace-design.css:105` | @media (max-width:660px) |

### `.has-persistent-nav :is(.topline h1,.page h1,.settings-heading h1,.section-head h1)` — font-size

| Value | Location | Conditions |
| --- | --- | --- |
| `clamp(36px,4vw,48px)` | `app/styles/workspace-design.css:29` | all widths |
| `28px` | `app/styles/workspace-design.css:106` | @media (max-width:660px) |

### `.practice-recent .section-head` — align-items

| Value | Location | Conditions |
| --- | --- | --- |
| `center` | `app/styles/workspace-design.css:179` | all widths |
| `flex-start` | `app/styles/workspace-design.css:245` | @media (max-width:660px) |

### `.practice-recent .section-head` — gap

| Value | Location | Conditions |
| --- | --- | --- |
| `16px` | `app/styles/workspace-design.css:179` | all widths |
| `12px` | `app/styles/workspace-design.css:245` | @media (max-width:660px) |

### `:is(.has-persistent-nav,.support-page) .section-head` — gap

| Value | Location | Conditions |
| --- | --- | --- |
| `20px` | `app/styles/system/components.css:26` | all widths |
| `16px` | `app/styles/system/responsive.css:61` | @media (max-width:660px) |

## .table-wrap
