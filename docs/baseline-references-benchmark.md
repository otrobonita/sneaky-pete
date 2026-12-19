# Baseline för tillgänglig penetrationstestning

*Verktygsöversikt och avsiktsförklaring för regel- och lagmässig grundutredning*

## 1. Bakgrund och vision

Traditionella penetrationstester (pentester) är ofta kostsamma, tidskrävande och kräver hög specialistkompetens. Samtidigt ökar hotbilden och kraven på systematiskt säkerhetsarbete för både små och stora organisationer.

Visionen med detta initiativ är att ta fram en ny typ av standardiserad "baseline" för penetrationstestning – ett lättillgängligt, säkert och delvis automatiserat grundtest som "alla" (utvecklingsteam, mindre företag och organisationer utan egen säkerhetsavdelning) enkelt kan köra för att höja sin grundläggande cybersäkerhetsnivå.

## 2. Avsiktsförklaring: Grundläggande utredning av regelverk och juridik

### Syfte

Avsikten är att genomföra en inledande, grundläggande undersökning för att kartlägga vilka lagar, regler, standarder och ansvarsförhållanden som måste ingå och beaktas för att en lättillgänglig baseline-modell för pentester ska vara laglig, trygg att använda och ge ett reellt värde gentemot kravställare.

### Områden som ska utredas

1. **Straffrätt och behörighet (Dataintrång)**
   - Tolkning av svensk lagstiftning kring dataintrång (Brottsbalken 4 kap. 9 c §) vid egenutförda och automatiserade tester.
   - Utformning av enkla, juridiskt hållbara mallar för skriftligt testtillstånd (Authorization to Test) och Rules of Engagement (RoE).
   - Tydliga tekniska och juridiska spärrar för att förhindra att tester av misstag träffar system utanför scope (t.ex. delade IP-adresser eller tredjepartstjänster).
2. **Dataskydd och personuppgifter (GDPR)**
   - Hur personuppgifter som eventuellt exponeras under ett test ska hanteras, loggas och raderas (dataminimering).
   - När personuppgiftsbiträdesavtal (PUB-avtal) krävs, särskilt om molnbaserade verktyg eller externa AI-modeller används i analysen.
3. **EU-direktiv och branschstandarder**
   - Kartläggning av hur en enkel baseline kan uppfylla eller stödja delar av kraven i:
     - NIS2-direktivet (säkerhetsåtgärder och regelbunden granskning).
     - DORA (Digital Operational Resilience Act – för finanssektorn).
     - CRA (Cyber Resilience Act – säkerhet i digitala produkter).
     - ISO/IEC 27001 och OWASP ASVS.
   - Tydlig gränsdragning: Vad en automatiserad baseline kan täcka, och när ett formellt, manuellt pentest av en oberoende tredje part fortfarande krävs.
4. **Molnleverantörer, drift och ansvarsfrågor**
   - Villkor och regler för säkerhetstestning hos stora moln- och hostingleverantörer (t.ex. AWS, Azure, Google Cloud).
   - Riskminimering för att undvika oavsiktliga driftstörningar (DoS) när icke-specialister kör verktygen.
   - Försäkringsaspekter (cyberförsäkring) och krav på säkerhetskopiering före test.
5. **Regelverk kring AI-stöd (EU AI Act)**
   - Om autonoma AI-agenter inkluderas i baselinen: bedömning av krav på transparens, loggning, datasäkerhet (lokala modeller vs. moln-API:er) samt mänsklig översyn (human-in-the-loop).

### Förväntat resultat av utredningen

- En juridisk och regulatorisk kravspecifikation för vad en "godkänd baseline" måste innehålla.
- En standardiserad checklista och ansvarsmall som användaren måste gå igenom innan ett test startas.
- En tydlig rekommendation kring vilka testtyper som är säkra och lämpliga att inkludera i ett "klicka-och-kör"-paket.

## 3. Verktygsöversikt (Programvara för penetrationstester)

Nedan följer en sammanställning av relevanta verktyg som utgör grunden för modern penetrationstestning och som kan utvärderas som byggstenar i en framtida baseline.

### A. Klassiska Open Source-verktyg

| Kategori | Verktyg | Licens | Användningsområde |
| --- | --- | --- | --- |
| Operativsystem | Kali Linux | Open source | Linuxdistribution med förinstallerade säkerhetsverktyg. |
| Nätverk & spaning | Nmap | NPSL | Kartlägger öppna portar, tjänster, versioner och OS. |
| | OWASP Amass | Apache 2.0 | Kartlägger extern attackyta (domäner, subdomäner, infrastruktur). |
| | Wireshark | GPLv2 | Fångar upp och analyserar nätverkstrafik på paketnivå. |
| Webb & API | ZAP (fd OWASP ZAP) | Apache 2.0 | Proxy och automatiserad skanner för webbappar och API:er. |
| | Nuclei | MIT | Snabb, mallbaserad skanner för kända sårbarheter och felkonfigurationer. |
| | ffuf | MIT | Web-fuzzer för att hitta dolda filer, kataloger och endpoints. |
| | sqlmap | GPLv2 | Automatiserar upptäckt och verifiering av SQL-injektioner. |
| Sårbarhetsskanning | OpenVAS (Greenbone) | GPLv2 | Nätverksskanner för kända sårbarheter (CVE:er). |
| Exploitation | Metasploit Framework | BSD-3 | Verifierar om sårbarheter går att utnyttja i praktiken. |
| Internt nät / AD | BloodHound (CE) | Apache 2.0 | Kartlägger attackvägar och behörigheter i Active Directory. |
| | NetExec & Impacket | BSD-2 / Apache | Testar inloggningar, SMB, LDAP och protokoll i Windows-miljöer. |
| Lösenord | Hashcat | MIT | GPU-accelererad testning av lösenordsstyrka på hashar. |
| | John the Ripper | GPLv2 | Testar lösenordsstyrka offline. |
| Moln & containrar | Trivy | Apache 2.0 | Skannar Docker-images, Kubernetes, kod och hemligheter. |
| | Prowler | Apache 2.0 | Granskar säkerhetskonfigurationer i AWS, Azure och GCP. |
| | Pacu / AzureHound | BSD-3 / GPLv3 | Molnspecifika säkerhetstester för AWS respektive Azure. |
| Mobilappar | MobSF / Frida | GPLv3 / wxWindows | Statisk och dynamisk analys av Android- och iOS-appar. |

### B. Open Source AI-agenter (Autonom testning)

| Verktyg | Licens | Användningsområde |
| --- | --- | --- |
| Strix | Apache 2.0 | Autonoma Python-agenter i Docker som testar kodbaser, webbappar och API:er (kan köras i CI/CD). |
| Shannon | Open source | White-box-testning som läser källkod och verifierar brister i körande appar (stödjer lokala LLM:er). |
| PentAGI | MIT | Självhostat ramverk med orkestrerade agentteam och webbgränssnitt (stödjer lokala LLM:er). |
| HexStrike AI | MIT | MCP-server som kopplar ihop 150+ klassiska säkerhetsverktyg med AI-kodagenter. |
| PentestGPT | MIT | Interaktiv och autonom AI-assistent, populär för lärande och labbmiljöer. |

### C. Kommersiella / Freemium-referensverktyg

Används ofta som branschstandard och kan fungera som referenspunkt vid utvärdering av open source-alternativen.

| Verktyg | Modell | Användningsområde |
| --- | --- | --- |
| Burp Suite | Gratis Community / Betald Pro | Branschstandard för manuell och halvautomatisk webb- och API-testning. |
| Tenable Nessus | Kommersiell / Gratis Essentials | Branschstandard för automatiserad sårbarhetsskanning av nätverk och servrar. |

## 4. Preliminär skiss: Vad en "Baseline" för alla bör omfatta

För att hålla tröskeln låg och risken för driftstörningar minimal kan en första version av baselinen fokusera på icke-destruktiva kontroller:

1. **Extern yta (Passiv/Lätt aktiv):** Kontroll av öppna portar, TLS/SSL-certifikat och exponerade tjänster (Nmap / Amass).
2. **Webb & API-hygien:** Mallbaserad kontroll av kända CVE:er, säkerhetsheaders och felkonfigurationer (Nuclei / ZAP baseline scan).
3. **Kod & Infrastruktur:** Skanning av beroenden, containrar och läckta API-nycklar (Trivy / Prowler).
4. **Begriplig rapport:** Automatisk sammanställning på klarspråk med prioriterade åtgärder kopplade till relevanta regelverk.
