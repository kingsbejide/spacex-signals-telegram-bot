import { register as registerStart } from "./start.js";
import { register as registerHelp } from "./help.js";
import { register as registerReset } from "./reset.js";

export function registerCommands(bot, deps) {
  registerStart(bot, deps);
  registerHelp(bot, deps);
  registerReset(bot, deps);
}
