"""Language tools that work on the contract's own wording (not on the app's fixed explanation templates).

  plain.py        legal English -> plain English (the "Simple English" converter), with safety checks
  ambiguity.py    unclear wording: vague standards, open-ended lists, unlimited discretion, modal verbs ...
  readability.py  reading level before / after (textstat) and a "legalese density" measure
  inflect.py      tiny verb/noun inflector used to expand the word list
  spacy_nlp.py    the one shared spaCy pipeline (tagger, parser, lemmatizer, entities)

Everything here is deterministic, runs on the CPU in milliseconds and needs no download beyond the spaCy model the
project already uses. The data files are in data/nlp/.
"""
