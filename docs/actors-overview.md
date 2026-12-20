# Who Breaks In, and What a Pen-Test Catches

> **Edited for an open repository.** The names of victim companies, products, services and platforms are replaced with neutral descriptions. The names that security research gives to attacker groups and malware are kept, as are the names of countries, open protocols and foundations. The original text is not part of this repository.

The image of the attacker as a lone teenager in a dark hoodie is generally misleading today. The vast majority of successful breaches and damages are driven either by organized business operations that function almost like regular software companies, or by pragmatic individuals and loose networks that choose the easiest way in—often through human error or forgotten configurations rather than cinematic coding magic.

Below is a character description of the main types of actors behind well-known breaches, and how well a classic penetration test (pen-test) actually captures their methods.

## 1. Organizations

### Ransomware Syndicates and the RaaS Ecosystem (eCrime)

This is the most tangible business risk for ordinary companies today. Modern ransomware networks effectively operate as B2B companies in a Ransomware-as-a-Service (RaaS) model: a core group develops malicious code and handles negotiations, payment infrastructure, and leak sites, while independent "affiliates" carry out the actual intrusions for a percentage of the profit.

- **Character and motivation:** Purely financial, pragmatic, and business-minded. They normally lack a political agenda and often select targets based on ability to pay and how painful an operational outage would be.
- **Typical modus operandi:** Gain entry via unpatched VPN/firewall appliances, leaked credentials, or phishing. Once inside, they move laterally in the directory service, steal sensitive data for double extortion, and delete backups before encrypting systems.
- **Known examples:** DarkSide behind the breach of a large US fuel pipeline operator (2021, via an old VPN account without MFA), Cl0p behind the attacks on a widely used managed file transfer product (2023, an unknown SQL injection in the software), and LockBit, which industrialized the affiliate model.
- **Coverage in a classic pen-test: High.** It is largely their playbook—scanning for known vulnerabilities, weak authentication, misconfigurations, and internal privilege escalation—that a classic network and web pen-test is built to simulate.

### Initial Access Brokers (IABs)

Not necessarily the same groups that cause the final damage, but a central part of the supply chain. They are the "wholesalers" of cybercrime.

- **Character and motivation:** Short-term profit-driven and volume-oriented. They rarely care which company they have breached—only about selling the access onward on closed forums.
- **Typical modus operandi:** Automated mass scanning for open RDP ports, weak passwords, stolen session cookies from infostealers, or newly discovered vulnerabilities in public web services and APIs.
- **Coverage in a classic pen-test: Very high.** External pen-tests and vulnerability scans are fundamentally about plugging the holes that IABs make a living finding first.

### State-Sponsored Actors (APTs, Advanced Persistent Threats)

State intelligence and military units (historically often linked to countries such as Russia, China, North Korea, and Iran).

- **Character and motivation:** Patient, well-funded, and disciplined. The goal is usually espionage, preparation for sabotage in critical infrastructure, or—as in North Korea's case—generating hard currency for the state via crypto thefts and extortion.
- **Typical modus operandi:** A broad toolbox. They combine advanced methods like compromised supply chains and unknown zero-day vulnerabilities with surprisingly simple flaws, as well as "living off the land" (using only the system's own administration tools to avoid leaving traces).
- **Known examples:** APT29 (through the update channel of a network management software vendor, 2020), Sandworm (NotPetya, 2017), Volt Typhoon (long-term presence in critical infrastructure using legitimate tools), and the breach of a large US credit bureau (2017, which US authorities linked to Chinese military actors exploiting an unpatched vulnerability in an open-source Java web framework).
- **Coverage in a classic pen-test: Low to medium.** A pen-test can stop them when they take shortcuts—like the well-known, unpatched web component in the credit bureau case—but a time-boxed test typically does not catch a compromised third-party vendor or someone waiting silently for a year.

### Ideologically Driven Groups (Hacktivists)

Often loosely assembled networks, sometimes with more or less open ties or sympathies toward a state in ongoing conflicts.

- **Character and motivation:** Political statements, revenge, or maximum publicity rather than money.
- **Typical modus operandi:** Distributed Denial of Service (DDoS) attacks, defacement of public websites, email leaks, and intrusions into poorly protected systems with weak passwords.
- **Coverage in a classic pen-test: High** when it comes to web vulnerabilities and exposed systems—though DDoS resilience is normally outside the scope of a classic pen-test.

## 2. Individuals and Loose Networks

### Automated Opportunists ("Spray and Pray")

Individual actors—ranging from beginners running pre-made scripts (script kiddies) to seasoned operators running botnets.

- **Character and motivation:** Convenience, quick money, or curiosity. They rarely target you specifically; they look for the lowest-hanging fruit across the entire internet.
- **Typical modus operandi:** Run public exploit scripts minutes after new vulnerabilities are released, test leaked password lists (credential stuffing), and search for exposed cloud storage and leftover API keys in public code repositories.
- **Coverage in a classic pen-test: Very high.** This is the absolute baseline that pen-testing and continuous vulnerability management are designed to eliminate.

### Youth Networks and Social Manipulators ("The Com")

Here the line between individual and organization blurs. These are often loosely connected, English-speaking networks of teenagers and young adults on chat and messaging platforms.

- **Character and motivation:** A mix of prestige, thrill-seeking, status within the community, and quick money. Often less patient and sometimes with poorer operational security than classic APTs, but extremely aggressive and fearless.
- **Typical modus operandi:** Rarely advanced software exploitation. Their core expertise is human manipulation: they call IT support (vishing) pretending to be employees who lost their phones, persuade the helpdesk to reset MFA, perform SIM swapping, spam MFA push notifications, or simply buy logins or assistance from employees.
- **Known examples:** Lapsus$ (2021–2022, hitting an identity provider, a chip maker, a ride-hailing company and a game studio, among others) and Scattered Spider (which compromised two large US casino and hotel operators in 2023 via helpdesk attacks in collaboration with ransomware actors).
- **Coverage in a classic pen-test: Low.** A purely technical pen-test of a web app or network will not detect that the helpdesk can be talked into resetting access over the phone. This requires targeted social engineering tests or broader red teaming.

### Insiders (Current and Former Employees or Contractors)

One of the hardest characters to detect, since the person is already inside the perimeter. Typically appears in two forms:

- **The deliberate saboteur or extortionist:** Usually driven by grievance, revenge, or personal gain. A well-known example is a case at a networking hardware company (2020–2021), where an employed developer with legitimate privileges stole source code and customer data and then extorted the company under the guise of being an anonymous external hacker.
- **The opportunistic former insider:** Someone who takes system knowledge—or leftover permissions—out the door with them. In the breach of a large US bank (2019), a former cloud engineer exploited a misconfigured web application firewall (an SSRF vulnerability) and overly broad IAM permissions in the bank's public cloud.
- **Coverage in a classic pen-test: Partial.** An internal pen-test or an assume breach engagement can reveal overly broad permissions, abandoned service accounts, and poor segmentation (as in the bank case), but has a harder time catching abuse by someone who is supposed to hold legitimate keys for their job.

### Gray-Hat Vulnerability Hunters

Technically skilled individuals who could normally work in bug bounty programs or security research, but who choose to cross the line into extortion or selling flaws on the black market.

- **Character and motivation:** Technical pride combined with frustration over poor pay or the lure of quick money.
- **Typical modus operandi:** Deep manual analysis of business logic, API permissions (such as IDOR—reading other customers' objects by changing an ID), authentication flows, and OWASP flaws.
- **Coverage in a classic pen-test: High.** This exact type of logical flaw and manual review is what separates a skilled human pen-tester from an automated scanner.

## 3. Comparison: What Does a Classic Pen-Test Cover?

| Actor type | Typical motivation | Most common entry vector | Classic pen-test coverage |
| :--- | :--- | :--- | :--- |
| Ransomware / RaaS | Money (business model) | Unpatched VPN or edge devices, phishing, the directory service | High (core scenario) |
| Initial access brokers | Quick resale | Open ports, stolen passwords, scanning | Very high |
| State-sponsored (APT) | Espionage, sabotage | Zero-days, supply chain, legitimate tools | Low to medium (catches shortcuts) |
| Hacktivists | Ideology, publicity | DDoS, simpler web flaws, leaks | High (except DDoS) |
| Opportunists / scripts | Low barrier, volume | Automated scanning, default passwords | Very high |
| Youth networks ("The Com") | Prestige, money, thrills | Helpdesk vishing, MFA fatigue, bribes | Low (requires social engineering) |
| Insiders | Revenge, money | Legitimate access, SSRF and IAM mistakes | Partial (with assume breach) |
| Gray-hat hunters | Money, ego | API flaws, broken business logic, IDOR | High (if manual test) |

## 4. The Blind Spots

In other words, the classic pen-test is extremely effective against the bulk of volume- and business-driven crime (IABs, opportunists, gray-hat hunters, and large parts of the ransomware ecosystem). The major blind spots where attackers still succeed today despite rigorous pen-testing usually involve identity and human manipulation (like Scattered Spider and Lapsus$), third-party and supply chains, and actors who already hold valid keys inside the environment.
