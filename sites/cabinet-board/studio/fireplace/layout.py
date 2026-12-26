# Everything the scene and the fire simulation share. Metres; x right, y into the wall, z up.
import numpy as np
FB=.07 # firebox floor
OW,SPR,RISE=1.16,.66,.22 # opening width, spring height above the floor of the firebox, rise of the arch
LOGS=[ # p0,p1,radius,seed,split,twist
 dict(p0=(-.40,.475,.222),p1=(.37,.49,.216),r=.090,seed=1.3,split=None,twist=.3),
 dict(p0=(-.36,.275,.205),p1=(.41,.262,.210),r=.074,seed=2.7,split=[(1.9,.42)],twist=0.),
 dict(p0=(-.31,.305,.350),p1=(.27,.455,.372),r=.060,seed=4.1,split=None,twist=1.1),
 dict(p0=(.35,.300,.335),p1=(-.10,.400,.462),r=.049,seed=5.9,split=[(1.2,.35),(-2.2,.6)],twist=.4),
 dict(p0=(-.20,.36,.125),p1=(.16,.385,.118),r=.030,seed=7.7,split=None,twist=.2),
]
CAM=dict(y=-4.4,z=1.02,W=3.62,zc=.735) # W: width of the wide picture at y=0; zc: height at its middle
CANDLES=[(-.80,-.035,.17,.019),(-.685,-.055,.115,.022),(.70,-.05,.135,.021),(.815,-.03,.20,.018)] # x,y,height,radius
MANTEL=1.325;CLOCK=(0,-.045,MANTEL+.150,.092)
