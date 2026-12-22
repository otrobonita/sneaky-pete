# Mapping confirmation

Confirmed on 2026-12-21 against the official pages:

- CWE, version 5.1: `https://cwe.mitre.org/data/definitions/<number>.html` for each id below. Every page answered HTTP 200, and the name in the table is the name the page gives.
- OWASP Top 10:2025: `https://owasp.org/Top10/2025/`. The category names are the names of that page.

Each catalog entry keeps its CWE list and OWASP Top 10:2025 category, and `mappingStatus` is `confirmed` for all fifty.

`CWE-613` (Insufficient Session Expiration) is deprecated and its mapping usage is PROHIBITED; the page suggests CWE-1463 (Insufficient Session Timeout Value) and CWE-1464 (Improper Session Invalidation). SP-12 therefore moved from CWE-613 to CWE-1463 and CWE-1464, and the catalog and the vision row changed together.

| Entry | CWE | OWASP Top 10:2025 |
| :--- | :--- | :--- |
| SP-01 | CWE-306 (Missing Authentication for Critical Functionality) | A07 (Authentication Failures) |
| SP-02 | CWE-639 (Authorization Bypass Through User-Controlled Key) | A01 (Broken Access Control) |
| SP-03 | CWE-639 (Authorization Bypass Through User-Controlled Key) | A01 (Broken Access Control) |
| SP-04 | CWE-602 (Client-Side Enforcement of Server-Side Security) | A06 (Insecure Design) |
| SP-05 | CWE-862 (Missing Authorization) | A01 (Broken Access Control) |
| SP-06 | CWE-862 (Missing Authorization) | A01 (Broken Access Control) |
| SP-07 | CWE-863 (Incorrect Authorization) | A01 (Broken Access Control) |
| SP-08 | CWE-798 (Use of Hard-coded Credentials) | A07 (Authentication Failures) |
| SP-09 | CWE-732 (Incorrect Permission Assignment for Critical Resource) | A02 (Security Misconfiguration) |
| SP-10 | CWE-639 (Authorization Bypass Through User-Controlled Key) | A01 (Broken Access Control) |
| SP-11 | CWE-347 (Improper Verification of Cryptographic Signature) | A04 (Cryptographic Failures) |
| SP-12 | CWE-1463 (Insufficient Session Timeout Value); CWE-1464 (Improper Session Invalidation) | A07 (Authentication Failures) |
| SP-13 | CWE-338 (Use of Cryptographically Weak Pseudo-Random Number Generator (PRNG)) | A04 (Cryptographic Failures) |
| SP-14 | CWE-916 (Use of Password Hash With Insufficient Computational Effort) | A04 (Cryptographic Failures) |
| SP-15 | CWE-352 (Cross-Site Request Forgery) | A01 (Broken Access Control) |
| SP-16 | CWE-798 (Use of Hard-coded Credentials) | A07 (Authentication Failures) |
| SP-17 | CWE-200 (Exposure of Sensitive Information to an Unauthorized Actor) | A02 (Security Misconfiguration) |
| SP-18 | CWE-489 (Active Debug Code) | A02 (Security Misconfiguration) |
| SP-19 | CWE-942 (Permissive Cross-domain Security Policy with Untrusted Domains) | A02 (Security Misconfiguration) |
| SP-20 | CWE-693 (Protection Mechanism Failure) | A02 (Security Misconfiguration) |
| SP-21 | CWE-79 (Improper Neutralization of Input During Web Page Generation) | A05 (Injection) |
| SP-22 | CWE-117 (Improper Output Neutralization for Logs) | A09 (Security Logging and Alerting Failures) |
| SP-23 | CWE-89 (Improper Neutralization of Special Elements used in an SQL Command) | A05 (Injection) |
| SP-24 | CWE-78 (Improper Neutralization of Special Elements used in an OS Command) | A05 (Injection) |
| SP-25 | CWE-22 (Improper Limitation of a Pathname to a Restricted Directory) | A01 (Broken Access Control) |
| SP-26 | CWE-918 (Server-Side Request Forgery) | A01 (Broken Access Control) |
| SP-27 | CWE-345 (Insufficient Verification of Data Authenticity) | A08 (Software or Data Integrity Failures) |
| SP-28 | CWE-472 (External Control of Assumed-Immutable Web Parameter) | A06 (Insecure Design) |
| SP-29 | CWE-20 (Improper Input Validation) | A05 (Injection) |
| SP-30 | CWE-915 (Improperly Controlled Modification of Dynamically-Determined Object Attributes) | A01 (Broken Access Control) |
| SP-31 | CWE-307 (Improper Restriction of Excessive Authentication Attempts) | A07 (Authentication Failures) |
| SP-32 | CWE-770 (Allocation of Resources Without Limits or Throttling) | A06 (Insecure Design) |
| SP-33 | CWE-400 (Uncontrolled Resource Consumption) | A06 (Insecure Design) |
| SP-34 | CWE-636 (Not Failing Securely) | A10 (Mishandling of Exceptional Conditions) |
| SP-35 | CWE-362 (Concurrent Execution using Shared Resource with Improper Synchronization) | A06 (Insecure Design) |
| SP-36 | CWE-1357 (Reliance on Insufficiently Trustworthy Component) | A03 (Software Supply Chain Failures) |
| SP-37 | CWE-1395 (Dependency on Vulnerable Third-Party Component) | A03 (Software Supply Chain Failures) |
| SP-38 | CWE-829 (Inclusion of Functionality from Untrusted Control Sphere) | A03 (Software Supply Chain Failures) |
| SP-39 | CWE-829 (Inclusion of Functionality from Untrusted Control Sphere) | A03 (Software Supply Chain Failures) |
| SP-40 | CWE-250 (Execution with Unnecessary Privileges) | A02 (Security Misconfiguration) |
| SP-41 | CWE-295 (Improper Certificate Validation) | A04 (Cryptographic Failures) |
| SP-42 | CWE-693 (Protection Mechanism Failure) | A08 (Software or Data Integrity Failures) |
| SP-43 | CWE-489 (Active Debug Code) | A02 (Security Misconfiguration) |
| SP-44 | CWE-358 (Improperly Implemented Security Check for Standard) | A06 (Insecure Design) |
| SP-45 | CWE-798 (Use of Hard-coded Credentials) | A03 (Software Supply Chain Failures) |
| SP-46 | CWE-94 (Improper Control of Generation of Code) | A05 (Injection) |
| SP-47 | CWE-1427 (Improper Neutralization of Input Used for LLM Prompting) | A06 (Insecure Design) |
| SP-48 | CWE-306 (Missing Authentication for Critical Functionality) | A07 (Authentication Failures) |
| SP-49 | CWE-200 (Exposure of Sensitive Information to an Unauthorized Actor) | A02 (Security Misconfiguration) |
| SP-50 | CWE-639 (Authorization Bypass Through User-Controlled Key) | A01 (Broken Access Control) |
