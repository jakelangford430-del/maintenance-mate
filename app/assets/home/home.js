// Public homepage: size overrides for step icons. Icons are injected by icons.js.
document.querySelectorAll('[data-size]').forEach(function(e){var s=e.dataset.size,v=e.querySelector('svg');if(v){v.setAttribute('width',s);v.setAttribute('height',s)}});
