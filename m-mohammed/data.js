/* بيانات المشاريع — الصور في مجلد img (منزّلة من حساب العميل في X، وتُستبدل بالملفات الأصلية عالية الدقة).
   الحقول الفاضية (المساحة، الموقع، الخامات، السنة) تتعبّى من العميل. */
const IMG = (id) => `img/${id}.jpg`;
const ar = (n) => String(n).padStart(2, '0').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const WORKS = [
  { id: 'entrance', t: 'مدخل ومنطقة تهيئة', k: 'سكني', scope: 'تصميم داخلي',
    desc: 'مدخل بثريا كريستال تتوسط المكان، جلسة بوكليه منحنية، وألواح خشب جوز مع لمسات عنابية.',
    area: '', place: '', status: 'تصميم', materials: 'خشب جوز · رخام · بوكليه · نحاس ذهبي', year: '',
    imgs: ['HU2eMJTXAAACRxv', 'HU2eMJfXwAAwC9u', 'HU2eMJbXIAAOVSN'] },
  { id: 'bedroom', t: 'غرفة نوم', k: 'سكني', scope: 'تصميم داخلي',
    desc: 'غرفة نوم بألوان هادية، جدار خشبي خلف السرير، ركن مكتب وتسريحة بمراية طولية.',
    area: '', place: '', status: 'تصميم', materials: 'خشب · قماش · سجاد منقوش', year: '',
    imgs: ['HURzlpxWQAAyS3u', 'HURzlpwXYAAz9DT', 'HURzlp4XoAAxtfM', 'HURzlp4WIAAjT46'] },
  { id: 'majlis', t: 'مجلس', k: 'سكني', scope: 'تصميم داخلي',
    desc: 'مجلس بجلسة أرضية بيضاء، مساند بنقشة السدو، وجدار تلفزيون بخشب ورفوف مضيئة.',
    area: '', place: '', status: 'تصميم', materials: 'خشب · قماش · سدو', year: '',
    imgs: ['HTtBkMXXQAAbRjk', 'HTtBkMXX0AA1ZLs', 'HTtBkMXWwAAhu0k', 'HTtBkMWXcAEQfPi'] },
  { id: 'lounge', t: 'صالة جلوس', k: '', scope: 'تصميم داخلي',
    desc: 'جلسة بإطلالة مفتوحة، سقف خشبي، وجدار لوحات.',
    area: '', place: '', status: 'تصميم', materials: 'خشب · حجر · قماش', year: '',
    imgs: ['HSqHgidXMAEYHRU', 'HSqHgidWEAAx3k7', 'HSqHgikWwAAUP1y', 'HSqHgicWQAAhCyT'] },
];
