// One place hands out turns to draw (plan step PP1, #283). The PDF engine draws on the
// browser's main thread and gives every drawing in progress a slice in turn, so what is
// started together is finished together, the largest last. Here:
// - a page of the page area starts at once, always;
// - a thumbnail's picture starts only while no page is being drawn, `few` at a time, the
//   lowest `rank` first (0: on screen, 1: only near the window), in the order asked.
// A picture already being drawn is not stopped: a page then shares the engine with at
// most `few` small drawings.
//
// Pure: no React, no PDF engine. `later` puts off the hand-out until everything asked for
// in the same moment is in, so that a page asked for together with pictures goes first.
export function makeTurns(few = 2, later = (run) => Promise.resolve().then(run)) {
  const waiting = [];
  let pages = 0;
  let small = 0;
  let due = false;

  const handOut = () => {
    due = false;
    while (!pages && small < few && waiting.length) {
      let at = 0;
      for (let i = 1; i < waiting.length; i++) if (waiting[i].rank < waiting[at].rank) at = i;
      const [job] = waiting.splice(at, 1);
      small++;
      job.started = true;
      job.start();
    }
  };
  const soon = () => {
    if (due) return;
    due = true;
    later(handOut);
  };

  return {
    // A page starts now. The answer ends its turn: call it when the page is drawn, has
    // failed or is taken away (calling it again does nothing).
    page() {
      pages++;
      let over = false;
      return () => {
        if (over) return;
        over = true;
        pages--;
        soon();
      };
    },
    // A picture: `start` is called when its turn comes. The answer: `rank(r)` changes its
    // rank while it waits; `done()` ends it, drawn, failed or no longer wanted (a picture
    // still waiting is then never started).
    small(start, rank = 1) {
      const job = { start, rank, started: false, over: false };
      waiting.push(job);
      soon();
      return {
        rank(r) {
          job.rank = r;
        },
        done() {
          if (job.over) return;
          job.over = true;
          if (job.started) {
            small--;
            soon();
          } else {
            waiting.splice(waiting.indexOf(job), 1);
          }
        },
      };
    },
    // for tests
    state: () => ({ pages, small, waiting: waiting.length }),
  };
}

// the viewer's own: one document is open at a time
export default makeTurns();
