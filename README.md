# turn-meter

turn-meter adds a one-line band above the Claude Code prompt box. It shows which turn you are on, how fast Claude wrote its last reply, what that turn and the whole session cost, and how much of the context window is in use.

```
↻ 3 │ ⚡ 128 tok/s │ ⛁ $0.35 / $6.92 │ ≡ ━━━━━━━──────── 45%                ✕
```

## What the band shows

| Icon | Shows | Where the number comes from |
| --- | --- | --- |
| Looping arrow | The turn number. Subagent turns are not counted. | The mod counts your turns. |
| Lightning bolt | Output speed of the last turn, in tokens per second. From the second turn on, a small line next to it shows how the speed has changed. | Output tokens the API reported for the turn, divided by the time the reply spent streaming. Thinking and tool calls count as output. |
| Coins | Cost of the last turn, then the cost of the session so far. | Claude Code's own cost figure, the one `/cost` prints. It is an estimate, not your bill, and usage inside a subscription plan is not charged per dollar. |
| Lines in a circle | How full the context window is, as a short line that fills up and a percentage. | Claude Code's own context figure, the same one the status line uses. The line turns amber at 80% and red at 95%. |

Every value starts at zero in a new session, and `/clear` sets them back to zero.

Hover over a block and a short description of it appears at the right end of the band. Click ✕ to hide the band, and type `/meter` to bring it back.

The mod makes no network calls. The figures it shows stay on your computer.

## Install

In a Claude Code terminal session, type:

```
/plugin install turn-meter --marketplace muhaideennausar/turn-meter
```

Answer `y` to add the marketplace, then press Enter to install it for your user.

From a shell:

```
claude plugin install turn-meter --marketplace muhaideennausar/turn-meter
```

The Claude desktop app does not run `/plugin`. Click **+** next to the prompt box, choose Plugins, then Add marketplace, enter `muhaideennausar/turn-meter`, and click Add plugin.

## Appearance

In the desktop app, the icons, the dividers and the context line are small SVG drawings in terracotta and cream, with darker versions for dark mode. A terminal cannot show images, so there the band uses plain characters instead (`↻ ⚡ $ ≡ │`).

## License

MIT. See [LICENSE](LICENSE).
