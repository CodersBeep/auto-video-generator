# Can you undo a fifty-fifty result?

Long-form narration draft for Sam and Jo. Read the section headings as edit cues. The ten-shot pilot distills this experiment.

## The bet

Sam has a prediction. Push a particular button on a quantum computer once, and the answer could be zero or one. Push that same button twice, and he can tell you the answer before you look. What could a second push possibly undo if the first one already picked an answer?

Jo takes the bet, with one condition. They have to say exactly when they look. She draws two circuits. Both start at zero. Both end with a measurement. One has a single operation in the middle. The other has two. Make a prediction for the second circuit now. Does it give another fifty-fifty split, or does it come back to zero?

## What comes out of the machine

Start with an ordinary bit. Write zero into it, leave it alone, then read it. You expect zero. Write one instead, and you expect one. You know what those labels mean because you can check them.

A qubit also gives one ordinary bit when you measure it this way. You never get a little piece of zero and a little piece of one printed on the screen. What's different is what you can do before you ask for that single answer.

Jo prepares the qubit at zero. The button in Sam's bet applies an operation called a Hadamard gate. On their circuit drawing it's the box marked H. Apply it once, then measure in the zero-or-one basis. On an ideal device, each answer now has a one-half chance.

Run that experiment a hundred times, preparing zero again each time. Would exactly fifty ones prove the machine works? No. Forty-eight ones would be quite an ordinary result too. Fifty-fifty describes the chance on each fresh run. It isn't a quota the last few runs have to fill.

## The detail the first test couldn't see

So far, Jo could have faked the machine with a fair coin. But there are two different qubit states that both give those same odds. Physicists call them plus and minus. For the plus state, the two contributions have the same sign. For the minus state, one has the opposite sign. Those signs belong to quantities called amplitudes.

Here's why Sam cares. When you measure immediately, squaring an amplitude erases its sign. Positive or negative, its square is positive. That measurement alone can't tell plus from minus. A gate applied before measurement can make the difference visible.

One H applied to zero prepares the plus state. Apply H to plus and you get zero. Apply H to minus instead and you get one. The two states looked identical in Jo's first test. This new test separates them perfectly on an ideal device.

## Cashing in the bet

Now follow the two boxes in Sam's circuit. The first H prepares plus. Nobody reads the qubit yet. The second H combines the amplitudes. For the outcome one, the contributions have equal size and opposite signs. They cancel. For zero, they reinforce. That cancellation and reinforcement is interference.

Sam writes zero on his prediction card. In the ideal circuit he'll be right every time. We can pinpoint the mistake in the opening question now. The first gate prepared a state. It was our decision to measure that produced a random recorded answer.

Change just one thing. Measure between the two gates and keep the reading. Half the time, the middle reading will be zero. The other half, it will be one. Starting from either measured state, the last H again gives equal odds for the final reading. Same two gate boxes. Different place for the measurement. Different prediction.

## How Jo would check real hardware

A real chip gives Jo another question. How often does the two-gate experiment actually return zero? Suppose she prepares and runs it a hundred times and gets ninety-five zeros. The other five are unexpected ones. That's a five percent observed failure fraction for this whole experiment.

That number alone can't tell her which part went wrong. Preparing zero, applying the gates and reading the answer can each introduce errors. For a comparison she can prepare zero and measure immediately, skipping both gates. If that simpler test also produces ones, blaming every failure on the second H would be a poor diagnosis.

This is one place a hybrid workflow makes concrete sense. A classical computer chooses a control setting, sends a circuit to the quantum device and counts the returned bits. It can adjust the setting and run another batch. The useful result is a comparison between settings. Putting two kinds of processor together doesn't by itself establish a speed advantage.

So could you undo a fifty-fifty result? If you already measured and wrote down a bit, Sam's trick won't erase that record. If you preserved the state and applied the second H before measuring, the two operations undo each other. The next time somebody shows you a quantum circuit, find the measurement mark first. In this bet, that little mark decides who wins.

The gate definition and inverse used in the example are documented in [IBM Quantum’s Hadamard gate reference](https://quantum.cloud.ibm.com/docs/en/api/qiskit/qiskit.circuit.library.HGate).
