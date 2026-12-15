(function () {
  'use strict';
  var review = CT.lib('review2'), science = CT.lib('science'), revision = CT.lib('revision');
  CT.scene({
    id: 'residual',
    build: function (scene) {
      review.badge(scene, 'residual');
      var intro = science.label(scene, 'intro', 280, 450, 1360, '', 'body');
      intro.style.fontSize = '46px';
      intro.style.lineHeight = '1.3';
      intro.style.textAlign = 'center';
      scene.el.intro = intro;
      CT.show(intro, 0);
    },
    steps: [
      {id: 'insert', dur: 1.2, update: function (t, scene) { revision.reveal(scene.el.intro, t); }},
      {id: 'linear', dur: .1, update: function () {}}
    ]
  });
})();
