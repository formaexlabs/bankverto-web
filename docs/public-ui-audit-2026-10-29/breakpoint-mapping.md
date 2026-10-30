# Width token migration

Canonical maximum widths: 480 / 660 / 920 / 1180px. Minimum widths that complement a maximum retain the +1px boundary. Height and motion queries are unchanged.

**Visual acceptance is pending.** `breakpoint-mapping.json` lists every changed media group and every enclosed selector with its source line.

| Query | Before | After | Intermediate test width | Media groups |
| --- | --- | --- | --- | --- |
| max | 720 | 660 | 690 | 1 |
| max | 430 | 480 | 455 | 2 |
| min | 1024 | 921 | 972 | 2 |
| max | 1023 | 920 | 971 | 10 |
| max | 760 | 660 | 710 | 10 |
| max | 1199 | 1180 | 1189 | 1 |
| max | 1100 | 1180 | 1140 | 4 |
| max | 650 | 660 | 655 | 1 |
| max | 640 | 660 | 650 | 2 |
| max | 1280 | 1180 | 1230 | 1 |
| min | 1001 | 921 | 961 | 1 |
| max | 1000 | 920 | 960 | 1 |
| max | 360 | 480 | 420 | 3 |
| max | 420 | 480 | 450 | 2 |
| max | 500 | 480 | 490 | 2 |
| max | 900 | 920 | 910 | 2 |
| min | 1600 | 1180 | 1390 | 1 |
| max | 860 | 920 | 890 | 1 |

All affected rules must be compared at the intermediate widths before this branch is merged.
