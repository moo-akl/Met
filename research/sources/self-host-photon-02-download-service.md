Source: https://download1.graphhopper.com/public/
Title: Photon Downloads - planet
Fetched: 2026-12-08T15:53:57.977Z

[Planet](https://download1.graphhopper.com/public/index.html) >>

# Planet

This is the download service for dumps of
[OpenStreetMap](https://openstreetmap.org/) data, preprocessed for
use with the [Photon](https://photon.komoot.io/) geocoder.
You can use these dumps to set up your own local Photon server.

## Sub-regions

There are smaller extracts for this region available.

| Region | DB dump | Countries |
| --- | --- | --- |
| [Africa](https://download1.graphhopper.com/public/africa/index.html) | ✓ | DZ, EG, EH, LY, MA, SD, TN, BJ, BF, CV, GH, GN, GW, CI, LR, ML, MR, NE, SN, GM, SL, TG, NG, AO, CM, CF, TD, CG, CD, GQ, GA, ST, BI, KE, MW, MZ, RW, TZ, UG, SS, ZM, ZW, ER, ET, DJ, SO, MG, MU, SC, KM, BW, LS, NA, ZA, SZ, SH |
| [Asia](https://download1.graphhopper.com/public/asia/index.html) | ✓ | KZ, KG, TJ, TM, UZ, BH, KW, OM, QA, SA, AE, YE, MV, LK, IO, AM, AZ, IR, IQ, IL, JO, LB, PS, SY, AF, BD, BT, NP, PK, CN, MN, KP, KR, TW, BN, KH, ID, LA, MY, MM, PH, SG, TH, TL, VN, IN, JP |
| [Australia-Oceania](https://download1.graphhopper.com/public/australia-oceania/index.html) | ✓ | AU, NZ, CK, FJ, KI, MH, FM, NR, NU, PW, PG, PN, WS, SB, TK, TO, TV, VU |
| [Europe](https://download1.graphhopper.com/public/europe/index.html) | ✓ | AL, BY, BE, BA, BG, HR, CY, CZ, EE, LT, LV, GB, IM, GG, JE, IS, FO, IE, FI, GE, GR, HU, IT, VA, SM, XK, CH, LI, MK, MT, MD, ME, NO, PL, PT, RO, RS, SI, SE, TR, UA, AD, AT, DK, ES, GI, FR, MC, DE, LU, NL, RU, SK |
| [North-America](https://download1.graphhopper.com/public/north-america/index.html) | ✓ | BZ, CR, SV, GT, HN, NI, PA, BS, CU, HT, DO, JM, AG, AI, BB, DM, GD, KN, KY, LC, MS, TC, TT, VC, VG, GL, BM, CA, US, MX |
| [South-America](https://download1.graphhopper.com/public/south-america/index.html) | ✓ | CL, BR, BO, CO, EC, PY, PE, UY, GY, VE, SR, FK, GS, AR |

## Downloads

### Database dump (tar.bz2)

| Photon version | Database dump | Size | Last update |
| --- | --- | --- | --- |
| 0.5.x | [photon-db-planet-0.5-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-0.5-latest.tar.bz2) | 101.0 GB | 2026-02-01 13:07:59 |
| 0.6.x | [photon-db-planet-0.6-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-0.6-latest.tar.bz2) | 101.0 GB | 2026-02-01 13:07:59 |
| 0.7.x ElasticSearch | [photon-db-planet-0.7ES-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-0.7ES-latest.tar.bz2) | 101.0 GB | 2026-02-01 13:07:59 |
| 0.7.x OpenSearch | [photon-db-planet-0.7OS-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-0.7OS-latest.tar.bz2) | 126.1 GB | 2026-01-31 10:27:24 |
| 1.x | [photon-db-planet-1.0-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-1.0-latest.tar.bz2) | 63.5 GB | 2026-12-01 12:38:28 |
| master | [photon-db-planet-master-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-master-latest.tar.bz2) | 66.5 GB | 2026-12-03 22:06:55 |

These files contain a ready-to-use Photon database. Download and unpack the file.
Then start Photon from the directory where you have unpacked the tarball.

The database dump only has support for the languages English, German, French
and local language. There is also no support for structured search or full
geometries. If you need more languages or any of the advanced features, use
the JSON data dump.

Please make sure to download the dump that fits with the major release number
of your Photon package. For **version 0.7**, extracts for both
ElasticSearch 5.6 and OpenSearch are provided. Choose what fits to the
jar file you downloaded.

**master** versions are built with the latest Photon version from GitHub.
They are only guaranteed to work with the version they have been built with, so
use with care.

### Json data dump (jsonl.zst)

| Photon version | Json data dump | Size | Last update |
| --- | --- | --- | --- |
| 0.7.x - 1.x | [photon-dump-planet-1.0-latest.jsonl.zst](https://download1.graphhopper.com/public/photon-dump-planet-1.0-latest.jsonl.zst) | 27.2 GB | 2026-12-07 06:58:22 |
| master | [photon-dump-planet-master-latest.jsonl.zst](https://download1.graphhopper.com/public/photon-dump-planet-master-latest.jsonl.zst) | 27.2 GB | 2026-12-03 09:58:19 |

This file contains a data dump, which can be used to build your own custom
Photon database. Download the file, then run an import like this:

`zstd --stdout -d photon-dump-*.jsonl.zst | java -jar photon.jar import -import-file -`

Json data dumps are guaranteed to work with the Photons versions given.

For more information on data dumps, see the
[documentation](https://github.com/komoot/photon/blob/master/docs/usage.md#importing-from-a-dump-file).

## Full directory listing

Here you find a listing of all available files including older versions.

| File | Size | Date |
| --- | --- | --- |
| [photon-db-250720.tar.bz2](https://download1.graphhopper.com/public/photon-db-250720.tar.bz2) | 101487514668 | 2025-07-20 23:34:55 |
| [photon-db-250720.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-250720.tar.bz2.md5) | 59 | 2025-07-20 23:47:22 |
| [photon-db-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-latest.tar.bz2) | 101487514668 | 2025-07-20 23:34:55 |
| [photon-db-latest.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-latest.tar.bz2.md5) | 59 | 2026-01-27 13:40:53 |
| [photon-db-planet-0.5-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-0.5-latest.tar.bz2) | 100956769302 | 2026-02-01 13:07:59 |
| [photon-db-planet-0.5-latest.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-0.5-latest.tar.bz2.md5) | 70 | 2026-02-02 04:34:53 |
| [photon-db-planet-0.6-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-0.6-latest.tar.bz2) | 100956769302 | 2026-02-01 13:07:59 |
| [photon-db-planet-0.6-latest.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-0.6-latest.tar.bz2.md5) | 70 | 2026-02-02 04:34:53 |
| [photon-db-planet-0.7ES-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-0.7ES-latest.tar.bz2) | 100956769302 | 2026-02-01 13:07:59 |
| [photon-db-planet-0.7ES-latest.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-0.7ES-latest.tar.bz2.md5) | 72 | 2026-02-02 04:34:53 |
| [photon-db-planet-0.7OS-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-0.7OS-latest.tar.bz2) | 126105739712 | 2026-01-31 10:27:24 |
| [photon-db-planet-0.7OS-latest.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-0.7OS-latest.tar.bz2.md5) | 72 | 2026-02-01 03:23:16 |
| [photon-db-planet-1.0-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-1.0-latest.tar.bz2) | 63502331717 | 2026-12-01 12:38:28 |
| [photon-db-planet-1.0-latest.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-1.0-latest.tar.bz2.md5) | 70 | 2026-12-02 06:59:13 |
| [photon-db-planet-master-261122.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-master-261122.tar.bz2) | 66479610393 | 2026-11-27 00:01:34 |
| [photon-db-planet-master-261122.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-master-261122.tar.bz2.md5) | 73 | 2026-11-27 00:22:38 |
| [photon-db-planet-master-261129.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-master-261129.tar.bz2) | 66479967179 | 2026-12-03 22:06:55 |
| [photon-db-planet-master-261129.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-master-261129.tar.bz2.md5) | 73 | 2026-12-03 22:43:01 |
| [photon-db-planet-master-latest.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-master-latest.tar.bz2) | 66479967179 | 2026-12-03 22:06:55 |
| [photon-db-planet-master-latest.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-master-latest.tar.bz2.md5) | 73 | 2026-12-04 17:43:53 |
| [photon-db-planet-release-261115.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-release-261115.tar.bz2) | 63271704602 | 2026-11-17 10:41:12 |
| [photon-db-planet-release-261115.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-release-261115.tar.bz2.md5) | 74 | 2026-11-17 11:11:38 |
| [photon-db-planet-release-261122.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-release-261122.tar.bz2) | 63451790875 | 2026-11-24 15:45:05 |
| [photon-db-planet-release-261122.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-release-261122.tar.bz2.md5) | 74 | 2026-11-24 17:23:04 |
| [photon-db-planet-release-261129.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-release-261129.tar.bz2) | 63502331717 | 2026-12-01 12:38:28 |
| [photon-db-planet-release-261129.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-release-261129.tar.bz2.md5) | 74 | 2026-12-01 14:40:57 |
| [photon-db-planet-release\_es-260126.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-release_es-260126.tar.bz2) | 100897564341 | 2026-01-29 01:44:20 |
| [photon-db-planet-release\_es-260126.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-release_es-260126.tar.bz2.md5) | 77 | 2026-01-29 02:00:53 |
| [photon-db-planet-release\_es-260129.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-release_es-260129.tar.bz2) | 100956769302 | 2026-02-01 13:07:59 |
| [photon-db-planet-release\_es-260129.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-release_es-260129.tar.bz2.md5) | 77 | 2026-02-01 13:21:25 |
| [photon-db-planet-release\_os-260126.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-release_os-260126.tar.bz2) | 125536632336 | 2026-01-27 23:10:36 |
| [photon-db-planet-release\_os-260126.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-release_os-260126.tar.bz2.md5) | 77 | 2026-01-27 23:31:02 |
| [photon-db-planet-release\_os-260129.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-release_os-260129.tar.bz2) | 126105739712 | 2026-01-31 10:27:24 |
| [photon-db-planet-release\_os-260129.tar.bz2.md5](https://download1.graphhopper.com/public/photon-db-planet-release_os-260129.tar.bz2.md5) | 77 | 2026-01-31 10:48:28 |
| [photon-db-planet-reverse-only.tar.bz2](https://download1.graphhopper.com/public/photon-db-planet-reverse-only.tar.bz2) | 31522046765 | 2026-02-16 11:07:36 |
| [photon-dump-planet-0.7-latest.jsonl.zst.md5](https://download1.graphhopper.com/public/photon-dump-planet-0.7-latest.jsonl.zst.md5) | 74 | 2026-01-31 00:14:14 |
| [photon-dump-planet-1.0-latest.jsonl.zst](https://download1.graphhopper.com/public/photon-dump-planet-1.0-latest.jsonl.zst) | 27229975061 | 2026-12-07 06:58:22 |
| [photon-dump-planet-1.0-latest.jsonl.zst.md5](https://download1.graphhopper.com/public/photon-dump-planet-1.0-latest.jsonl.zst.md5) | 74 | 2026-12-07 07:05:55 |
| [photon-dump-planet-master-261122.jsonl.zst](https://download1.graphhopper.com/public/photon-dump-planet-master-261122.jsonl.zst) | 27153245198 | 2026-11-26 12:05:38 |
| [photon-dump-planet-master-261122.jsonl.zst.md5](https://download1.graphhopper.com/public/photon-dump-planet-master-261122.jsonl.zst.md5) | 77 | 2026-11-26 12:10:28 |
| [photon-dump-planet-master-261129.jsonl.zst](https://download1.graphhopper.com/public/photon-dump-planet-master-261129.jsonl.zst) | 27187814413 | 2026-12-03 09:58:19 |
| [photon-dump-planet-master-261129.jsonl.zst.md5](https://download1.graphhopper.com/public/photon-dump-planet-master-261129.jsonl.zst.md5) | 77 | 2026-12-03 10:00:47 |
| [photon-dump-planet-master-latest.jsonl.zst](https://download1.graphhopper.com/public/photon-dump-planet-master-latest.jsonl.zst) | 27187814413 | 2026-12-03 09:58:19 |
| [photon-dump-planet-master-latest.jsonl.zst.md5](https://download1.graphhopper.com/public/photon-dump-planet-master-latest.jsonl.zst.md5) | 77 | 2026-12-03 10:07:28 |
| [photon-dump-planet-release-261115.jsonl.zst](https://download1.graphhopper.com/public/photon-dump-planet-release-261115.jsonl.zst) | 27115044730 | 2026-11-16 06:33:06 |
| [photon-dump-planet-release-261115.jsonl.zst.md5](https://download1.graphhopper.com/public/photon-dump-planet-release-261115.jsonl.zst.md5) | 78 | 2026-11-16 06:35:21 |
| [photon-dump-planet-release-261122.jsonl.zst](https://download1.graphhopper.com/public/photon-dump-planet-release-261122.jsonl.zst) | 27152999968 | 2026-11-23 06:37:08 |
| [photon-dump-planet-release-261122.jsonl.zst.md5](https://download1.graphhopper.com/public/photon-dump-planet-release-261122.jsonl.zst.md5) | 78 | 2026-11-23 10:09:13 |
| [photon-dump-planet-release-261129.jsonl.zst](https://download1.graphhopper.com/public/photon-dump-planet-release-261129.jsonl.zst) | 27187605662 | 2026-11-30 06:43:16 |
| [photon-dump-planet-release-261129.jsonl.zst.md5](https://download1.graphhopper.com/public/photon-dump-planet-release-261129.jsonl.zst.md5) | 78 | 2026-11-30 06:45:34 |
| [photon-dump-planet-release-261206.jsonl.zst](https://download1.graphhopper.com/public/photon-dump-planet-release-261206.jsonl.zst) | 27229975061 | 2026-12-07 06:58:22 |
| [photon-dump-planet-release-261206.jsonl.zst.md5](https://download1.graphhopper.com/public/photon-dump-planet-release-261206.jsonl.zst.md5) | 78 | 2026-12-07 07:00:49 |