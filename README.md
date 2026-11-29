<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.svg">
    <img alt="turn-meter: a band above the Claude Code prompt showing turn 3, 128 tokens per second, $0.35 of $6.92 and 45% of the context window" src="assets/hero-light.svg" width="100%">
  </picture>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-d97757?style=flat-square"></a>
  <img alt="Plugin for Claude Code" src="https://img.shields.io/badge/Claude%20Code-plugin-8c7b72?style=flat-square">
  <img alt="Version 0.1.0" src="https://img.shields.io/badge/version-0.1.0-6e5d55?style=flat-square">
  <img alt="No network calls" src="https://img.shields.io/badge/network%20calls-none-8c7b72?style=flat-square">
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#what-the-band-shows">What it shows</a> ·
  <a href="#using-it">Using it</a> ·
  <a href="#appearance">Appearance</a>
</p>

turn-meter adds a one-line band above the Claude Code prompt box. It shows which turn you are on, how fast Claude wrote its last reply, what that turn and the whole session cost, and how much of the context window is in use.

## Install

In a Claude Code terminal session:

```
/plugin install turn-meter --marketplace muhaideennausar/turn-meter
```

Answer `y` to add the marketplace, then press Enter to install it for your user. The band appears in your next session.

From a shell:

```
claude plugin install turn-meter --marketplace muhaideennausar/turn-meter
```

The Claude desktop app does not run `/plugin`. Click **+** next to the prompt box, choose Plugins, then Add marketplace, enter `muhaideennausar/turn-meter`, and click Add plugin.

## What the band shows

| | Shows | Where the number comes from |
| :---: | --- | --- |
| ↻ | The turn number. Subagent turns are not counted. | The mod counts your turns. |
| ⚡ | Output speed of the last turn, in tokens per second. From the second turn on, a small line next to it shows how the speed has changed. | Output tokens the API reported for the turn, divided by the time the reply spent streaming. Thinking and tool calls count as output. |
| ⛁ | Cost of the last turn, then the cost of the session so far. | Claude Code's own cost figure, the one `/cost` prints. It is an estimate, not your bill, and usage inside a subscription plan is not charged per dollar. |
| ≡ | How full the context window is, as a short line that fills up and a percentage. | Claude Code's own context figure, the same one the status line uses. The line turns amber at 80% and red at 95%. |

## Using it

Every value starts at zero in a new session, and `/clear` sets them back to zero.

Hover over a block and a short description of it appears at the right end of the band. Click ✕ to hide the band, and type `/meter` to bring it back.

The mod makes no network calls. The figures it shows stay on your computer.

## Appearance

In the desktop app, the icons, the dividers and the context line are small SVG drawings in terracotta and cream, with darker versions for dark mode. A terminal cannot show images, so there the band uses plain characters instead (`↻ ⚡ $ ≡ │`).

## License

MIT. See [LICENSE](LICENSE).
