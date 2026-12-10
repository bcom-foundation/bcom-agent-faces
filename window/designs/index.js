// The designs the window can draw, by id. A new design is a file in this folder with
// the same shape as soft.js ({ id, name, draw(look, expr, catalog, agent), options }), listed
// here and in gallery.html. The window uses the one named as "design" in the settings file.
module.exports = {
  soft: require('./soft'),
};
