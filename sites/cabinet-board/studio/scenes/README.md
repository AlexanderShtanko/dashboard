# Как сделаны живые фоны

Картинки в `dist/{newyear,snow,rain,clouds,stars,aurora,fireflies,aquarium}/` получены этими скриптами. В расширение и на сайт скрипты не попадают: нужны, только если захочется изменить саму сцену. Камин сделан раньше и лежит в `studio/fireplace/`.

Всё построено кодом, внешних моделей, фотографий и текстур нет. Сцены рендерит Blender (модуль `bpy`, Cycles), облака, Млечный путь и сияние считаются отдельно на numba. Свет каждой сцены разделён на слои (день, фонари, луна, гирлянда…), поэтому страница сама складывает их: темы плавно переходят одна в другую, огни мерцают, а снег, рыбы, дождь и туман живут в шейдере.

- `geo.py`, `base.py`, `rig.py`, `land_common.py`: общая геометрия, материалы, камера, слои света и карта глубины.
- `newyear.py`, `fir.py`, `packny.py`: новогодняя комната, ель и координаты каждой лампочки (`out/ny.json`, из него списки в `core/newyear.js`).
- `forest.py`, `packforest.py`: снежная поляна с домиком.
- `city.py`, `packcity.py`: улица за мокрым стеклом (размытая, как видит её объектив, наведённый на капли).
- `land.py`, `packland.py`: горы и озёра для сияния и звёздного неба, рельеф прорезан симуляцией рек.
- `aurora_film.py`: плёнка сияния, полосы света вдоль магнитного поля; `milky.py`: Млечный путь.
- `clouds.py`, `packclouds.py`: объёмные облака, восемь моментов, которые перетекают друг в друга.
- `meadow.py`, `packmeadow.py`: луг со светлячками; `aqua.py`, `fish.py`, `packaqua.py`: аквариум и рыбы.
- `stills.cjs`, `stills.py`: заставки `*-still-*.webp` и превью `swatch-*.webp`, снятые с самой страницы.

Порядок запуска (Python 3.13, несколько часов на четырёх ядрах; нужен `ffmpeg` с VP9):

```
pip install bpy numpy scipy numba pillow && mkdir -p out
D=../../dist
python newyear.py wide && python newyear.py tall && python packny.py $D/newyear
python forest.py wide && python forest.py tall && python packforest.py final $D/snow
python city.py wide && python packcity.py $D/rain
python land.py aurora wide && python land.py aurora tall && python packland.py aurora final $D/aurora
python milky.py && python land.py stars wide && python land.py stars tall && python packland.py stars final $D/stars
python aurora_film.py film
ffmpeg -i out/aurora_raw.mkv -pix_fmt yuv420p -c:v libvpx-vp9 -b:v 0 -crf 22 -g 120 $D/aurora/aurora.webm
ffmpeg -i out/aurora_raw.mkv -frames:v 1 -quality 90 $D/aurora/aurora.webp
python clouds.py final && python packclouds.py $D/clouds
python meadow.py wide && python meadow.py tall && python packmeadow.py final $D/fireflies
python fish.py && python aqua.py wide && python aqua.py tall && python packaqua.py final $D/aquarium
node stills.cjs newyear snow rain aurora stars clouds fireflies aquarium
```

Расположение сцены в кадре записано в `PICTURES` каждого модуля `dist/core/*.js`; если поменять камеру здесь, поменяйте и там. `packaqua.py` печатает места рыб на листе: это `KINDS` в `core/aquarium.js`.
