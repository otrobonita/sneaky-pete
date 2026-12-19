# Security Policy

Sneaky Pete is a security testing tool. A flaw in it can hurt the people who trust its reports, so reports about Pete itself are welcome.

## Reporting a Vulnerability

**Do not open a public issue.** Report it privately through GitHub: open the **Security** tab of this repository and choose **Report a vulnerability**. Only the maintainers see the report.

Please include:

- the commit or version you tested;
- the steps to reproduce, with the smallest repository or input that shows the problem;
- what an attacker gains;
- any safe evidence you can share.

Do not include live secrets, personal data or a real organization's code. Make a small repository that shows the problem instead.

## What Counts

A vulnerability in Pete itself, for example:

- a scanned repository makes Pete run code, write outside its output, or reach the network in lane 0;
- a report leaks a secret it found, beyond the redacted form in section 2.2 of the [specification](./specs/sneaky-pete-spec.md);
- a scanned repository makes a scan stop, skip files or hide a finding without saying so in the report;
- a run starts while a stop file exists;
- the dependencies, the workflows or the release process can be used to change what users install.

## What Does Not Count

- **A flaw that Pete finds in another project.** Report it to that project, privately.
- **A missed flaw or a false alarm.** Open a normal issue. A check that misses a whole class of flaws, so that users believe they are safe, may be reported privately.
- **A problem in one installation of Pete**, such as its permissions, tokens or scope settings. Report it to whoever runs that installation. If Pete's defaults or documentation lead people into that setting, that does count: report it here.
- **The 47 catalog entries that are not built yet.** The [README](./README.md) lists what runs today.

## Supported Versions

There is no release yet. Fixes go to the `main` branch. Once releases exist, this section will say which ones receive fixes.

## What Happens Next

Pete is a community project, and there is no promised response time. A confirmed flaw is fixed on `main` and published as a GitHub security advisory, crediting you if you wish. Please keep the details private until the advisory is out. If you get no answer, you may disclose after 90 days, so that people who run Pete can protect themselves.

## Testing Pete Safely

Pete is meant to test code and systems that you are allowed to test. Never point it at a system you do not own or have permission to test, and never test a vulnerability report against someone else's system.
