# society-simulator

Chat society simulator for one player. The agent asks for a time and a
place, from a city to worldwide, then locks an office for a ruler, a
government role, an institution, or a world manipulator. Each action is
resolved from historical analogs and one stated probability, and the
situation sheet is updated.

This is a `maiconfz` community package, not an official agents-repo product.
Play stays in chat. A resolution is a probabilistic analog. It is not a
score and it is not a forecast.

## The three locks

The agent asks only for a lock that is still missing.

- Time. A date, a year, a decade, a reign, an era, a range, or another
  historical time phrase.
- Place. A city, a country, another real polity, or worldwide.
- Office. A ruler, a named government role, an institution, or a world
  manipulator.

## Situation sheet

Every reply ends with the full sheet: the locked time, the working start,
the current moment, the place, the office, the pressure line, open tensions,
actors still pushing, an aim if you stated one, open promises, the last time
step, the last resolution, and a line that this is a scenario rather than a
forecast.

## What can refuse

A vote, a court, a ministry, or a province can block an action. The reply
names the rule. A faction, a court, a crowd, a neighbor, or a market can
keep acting. Money or a decree does not instantly create skilled people,
fuel, trust, or obedience.

## Usage

From the registry repository root:

```bash
npm run package:build -- --package maiconfz/society-simulator
npm run package:validate-artifacts -- \
  --package maiconfz/society-simulator \
  --version 1.0.0
```

The build script runs preflight validation before it writes `versions/`.
Do not edit files under `versions/` by hand.
