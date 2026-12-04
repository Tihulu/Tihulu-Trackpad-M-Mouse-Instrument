import os, qt, slicer
w=slicer.qSlicerWebWidget()
def done(*args):
    print("BROWSER_DOM",args[-1],flush=True)
    slicer.util.exit()
def read(*args):
    qt.QTimer.singleShot(150, lambda: w.evalJS("document.body.outerHTML"))
w.evalResult.connect(done)
w.loadFinished.connect(read)
w.setUrl(os.environ["LAYOUT_FIXTURE_URL"])
qt.QTimer.singleShot(10000,lambda: slicer.util.exit(1))
